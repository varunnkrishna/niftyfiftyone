import { cacheRaw } from '../cache-io';

export interface FlowsData {
  fii: number;
  dii: number;
  net: number;
}

const NSE_FII_DII_URL = 'https://www.nseindia.com/api/fiidiiTradeReact';

function parseCr(value: string): number {
  return Math.round(parseFloat(value) * 100) / 100;
}

function toNseDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d}-${months[Number(m) - 1]}-${y}`;
}

/** FII/DII provisional cash figures often publish late in the evening — may
 * not be available at run time. Caller hides the flows block on null, per
 * the partial-data rule; it does not HOLD the page. */
export async function fetchFlows(dateStr: string): Promise<FlowsData | null> {
  const res = await fetch(NSE_FII_DII_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{
    category: string;
    date: string;
    buyValue: string;
    sellValue: string;
    netValue: string;
  }>;
  await cacheRaw(dateStr, 'flows', rows);

  const nseDate = toNseDate(dateStr);
  const dii = rows.find((r) => r.category === 'DII' && r.date === nseDate);
  const fii = rows.find((r) => r.category === 'FII/FPI' && r.date === nseDate);
  if (!dii || !fii) return null;

  const fiiNet = parseCr(fii.netValue);
  const diiNet = parseCr(dii.netValue);
  return { fii: fiiNet, dii: diiNet, net: Math.round((fiiNet + diiNet) * 100) / 100 };
}
