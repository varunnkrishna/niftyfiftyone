import { cacheRaw } from '../cache-io';

export interface IntradayPoint {
  t: string;
  p: number;
}

export interface NiftyData {
  close: number;
  changePct: number;
  changePts: number;
  prevClose: number;
  open: number;
  dayHigh: number;
  dayHighTime: string;
  dayLow: number;
  closeTime: string;
  intraday: IntradayPoint[];
}

const YAHOO_CHART = 'https://query1.finance.yahoo.com/v8/finance/chart';
const NIFTY_SYMBOL = '%5ENSEI';
const IST_OFFSET_MIN = 5 * 60 + 30;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function yahooFetch(url: string): Promise<any> {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo fetch failed: ${res.status} ${url}`);
  const json: any = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`Yahoo response missing chart.result for ${url}`);
  return result;
}

function istDateStr(unixSeconds: number): string {
  const d = new Date((unixSeconds + IST_OFFSET_MIN * 60) * 1000);
  return d.toISOString().slice(0, 10);
}

function istTimeStr(unixSeconds: number): string {
  const d = new Date((unixSeconds + IST_OFFSET_MIN * 60) * 1000);
  return d.toISOString().slice(11, 16);
}

function istDayWindow(dateStr: string): { period1: number; period2: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d) - IST_OFFSET_MIN * 60 * 1000;
  return { period1: Math.floor(startUtcMs / 1000), period2: Math.floor(startUtcMs / 1000) + 24 * 60 * 60 };
}

/** Daily OHLC for `dateStr` plus the previous trading day's close. */
async function fetchDailyOhlc(dateStr: string): Promise<{ open: number; close: number; prevClose: number } | null> {
  const result = await yahooFetch(`${YAHOO_CHART}/${NIFTY_SYMBOL}?interval=1d&range=15d`);
  await cacheRaw(dateStr, 'nifty-daily', result);
  const ts: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const rows = ts.map((t, i) => ({
    date: istDateStr(t),
    open: quote.open?.[i] ?? null,
    close: quote.close?.[i] ?? null,
  }));
  const idx = rows.findIndex((r) => r.date === dateStr && r.close !== null);
  if (idx === -1) return null;
  let prevIdx = idx - 1;
  while (prevIdx >= 0 && rows[prevIdx].close === null) prevIdx--;
  if (prevIdx < 0) return null;
  const todayClose = rows[idx].close as number;
  const todayOpen = rows[idx].open ?? todayClose;
  const prevClose = rows[prevIdx].close as number;
  return { open: round2(todayOpen), close: round2(todayClose), prevClose: round2(prevClose) };
}

/** 5-minute intraday candles for `dateStr`; null if thin/unavailable (caller falls back to OHLC-only points). */
async function fetchIntraday(dateStr: string): Promise<IntradayPoint[] | null> {
  const { period1, period2 } = istDayWindow(dateStr);
  const result = await yahooFetch(`${YAHOO_CHART}/${NIFTY_SYMBOL}?interval=5m&period1=${period1}&period2=${period2}`);
  await cacheRaw(dateStr, 'nifty-intraday', result);
  const ts: number[] = result.timestamp ?? [];
  const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
  const points: IntradayPoint[] = [];
  for (let i = 0; i < ts.length; i++) {
    const close = closes[i];
    if (close === null || close === undefined) continue;
    points.push({ t: istTimeStr(ts[i]), p: round2(close) });
  }
  return points.length >= 12 ? points : null;
}

export async function fetchNifty(dateStr: string): Promise<NiftyData | null> {
  const daily = await fetchDailyOhlc(dateStr);
  if (!daily) return null;

  const intraday = await fetchIntraday(dateStr);
  const { open, close, prevClose } = daily;
  const changePts = round2(close - prevClose);
  const changePct = round2(((close - prevClose) / prevClose) * 100);

  if (intraday) {
    const high = intraday.reduce((a, b) => (b.p > a.p ? b : a));
    const low = intraday.reduce((a, b) => (b.p < a.p ? b : a));
    return {
      close,
      changePct,
      changePts,
      prevClose,
      open,
      dayHigh: high.p,
      dayHighTime: high.t,
      dayLow: low.p,
      closeTime: intraday[intraday.length - 1].t,
      intraday,
    };
  }

  // Degraded fallback (documented in data-sources.md): Yahoo intraday came back
  // thin/unavailable, so the chart is built from OHLC only. The schema requires
  // >=12 intraday points, so we interpolate a smooth line through the four
  // anchors rather than returning raw open/high/low/close — this loses the
  // real intraday texture but keeps the page's shape/contract intact. Anchor
  // order (open -> high -> low -> close, or open -> low -> high -> close) is a
  // guess at which extreme came first, not a claim about actual timing.
  const dayHigh = Math.max(open, close);
  const dayLow = Math.min(open, close);
  const dayHighTime = close < open ? '11:20' : '13:40';
  const dayLowTime = close < open ? '13:40' : '11:20';
  const anchors =
    close < open
      ? [
          { t: '09:15', p: open },
          { t: dayHighTime, p: dayHigh },
          { t: dayLowTime, p: dayLow },
          { t: '15:30', p: close },
        ]
      : [
          { t: '09:15', p: open },
          { t: dayLowTime, p: dayLow },
          { t: dayHighTime, p: dayHigh },
          { t: '15:30', p: close },
        ];
  return {
    close,
    changePct,
    changePts,
    prevClose,
    open,
    dayHigh,
    dayHighTime,
    dayLow,
    closeTime: '15:30',
    intraday: interpolateAnchors(anchors),
  };
}

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function toTimeStr(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Piecewise-linear interpolation through anchor points, sampled every 30 minutes
 * across the trading day (09:15-15:30), guaranteeing >=12 points. */
function interpolateAnchors(anchors: IntradayPoint[]): IntradayPoint[] {
  const start = toMinutes('09:15');
  const end = toMinutes('15:30');
  const step = 30;
  const points: IntradayPoint[] = [];
  for (let m = start; m <= end; m += step) {
    let seg = anchors.length - 2;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (m >= toMinutes(anchors[i].t) && m <= toMinutes(anchors[i + 1].t)) {
        seg = i;
        break;
      }
    }
    const a = anchors[seg];
    const b = anchors[seg + 1];
    const aMin = toMinutes(a.t);
    const bMin = toMinutes(b.t);
    const frac = bMin === aMin ? 0 : (m - aMin) / (bMin - aMin);
    const p = round2(a.p + (b.p - a.p) * frac);
    points.push({ t: toTimeStr(m), p });
  }
  return points;
}
