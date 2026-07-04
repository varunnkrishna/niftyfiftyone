import { cacheRaw } from '../cache-io';

export interface UsMarketData {
  dow: number;
  nasdaq: number;
  sp500: number;
}

const YAHOO_CHART = 'https://query1.finance.yahoo.com/v8/finance/chart';
const SYMBOLS = { dow: '%5EDJI', nasdaq: '%5EIXIC', sp500: '%5EGSPC' } as const;

async function pctChange(symbol: string, dateStr: string, name: string): Promise<number | null> {
  const res = await fetch(`${YAHOO_CHART}/${symbol}?interval=1d&range=10d`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) return null;
  const json: any = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) return null;
  await cacheRaw(dateStr, `us-${name}`, result);

  const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
  const clean = closes.filter((c): c is number => c !== null && c !== undefined);
  if (clean.length < 2) return null;
  const last = clean[clean.length - 1];
  const prev = clean[clean.length - 2];
  return Math.round(((last - prev) / prev) * 100 * 100) / 100;
}

/** Previous US close — "last night" from India's perspective, so it's ready
 * well before the Indian market closes. */
export async function fetchUsMarket(dateStr: string): Promise<UsMarketData | null> {
  const [dow, nasdaq, sp500] = await Promise.all([
    pctChange(SYMBOLS.dow, dateStr, 'dow'),
    pctChange(SYMBOLS.nasdaq, dateStr, 'nasdaq'),
    pctChange(SYMBOLS.sp500, dateStr, 'sp500'),
  ]);
  if (dow === null || nasdaq === null || sp500 === null) return null;
  return { dow, nasdaq, sp500 };
}
