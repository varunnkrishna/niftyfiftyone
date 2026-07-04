import { cacheRaw } from '../cache-io';

export interface FeverData {
  vix: number;
  vixChangePct: number;
  level: 'Calm' | 'Warm' | 'Hot' | 'Feverish';
  trend: 'rising' | 'falling' | 'flat';
}

const YAHOO_CHART = 'https://query1.finance.yahoo.com/v8/finance/chart';
const VIX_SYMBOL = '%5EINDIAVIX';

// Tune these bands per data-sources.md.
function levelFor(vix: number): FeverData['level'] {
  if (vix < 13) return 'Calm';
  if (vix < 16) return 'Warm';
  if (vix < 20) return 'Hot';
  return 'Feverish';
}

function trendFor(changePct: number): FeverData['trend'] {
  if (changePct > 1) return 'rising';
  if (changePct < -1) return 'falling';
  return 'flat';
}

export async function fetchFever(dateStr: string): Promise<FeverData | null> {
  const res = await fetch(`${YAHOO_CHART}/${VIX_SYMBOL}?interval=1d&range=10d`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) return null;
  const json: any = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) return null;
  await cacheRaw(dateStr, 'fever', result);

  const ts: number[] = result.timestamp ?? [];
  const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
  const rows = ts
    .map((t, i) => ({ t, close: closes[i] }))
    .filter((r): r is { t: number; close: number } => r.close !== null && r.close !== undefined);
  if (rows.length < 2) return null;

  const vix = Math.round(rows[rows.length - 1].close * 100) / 100;
  const prev = rows[rows.length - 2].close;
  const vixChangePct = Math.round(((vix - prev) / prev) * 100 * 100) / 100;

  return { vix, vixChangePct, level: levelFor(vix), trend: trendFor(vixChangePct) };
}
