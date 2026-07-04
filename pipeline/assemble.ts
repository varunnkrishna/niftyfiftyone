import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchNifty } from './fetch/nifty';
import { fetchFever, type FeverData } from './fetch/fever';
import { fetchFlows, type FlowsData } from './fetch/flows';
import { fetchUsMarket, type UsMarketData } from './fetch/us-market';
import { fetchNews } from './fetch/news';
import { getMarketOpenInfo, resumesText } from './calendar';
import { getDeskNote } from './desk-note';
import type { Day } from '../content/schema';

const DAYS_DIR = path.join(import.meta.dirname, '..', 'content', 'days');

function feverNote(fever: FeverData): string {
  const base: Record<FeverData['level'], string> = {
    Calm: 'Markets are calm — options are relatively cheap.',
    Warm: 'Nerves are ticking up — options are getting a bit pricier.',
    Hot: 'Nervousness is high — hedging is getting expensive.',
    Feverish: 'Fear is elevated — this is when options get very expensive.',
  };
  const suffix: Record<FeverData['trend'], string> = {
    rising: ' And it’s still climbing.',
    falling: ' But it’s cooling off.',
    flat: '',
  };
  return base[fever.level] + suffix[fever.trend];
}

function flowsLine(flows: FlowsData): string {
  const fiiBuy = flows.fii >= 0;
  const diiBuy = flows.dii >= 0;
  if (fiiBuy && diiBuy) return 'Both foreign and domestic investors were net buyers today.';
  if (!fiiBuy && !diiBuy) return 'Both foreign and domestic investors were net sellers today.';
  if (!fiiBuy && diiBuy) {
    return flows.net < 0
      ? 'Foreign selling outweighed domestic buying today.'
      : 'Domestic buying more than offset foreign selling today.';
  }
  return flows.net < 0
    ? 'Domestic selling outweighed foreign buying today.'
    : 'Foreign buying more than offset domestic selling today.';
}

function usMarketLine(us: UsMarketData): string {
  const avg = (us.dow + us.nasdaq + us.sp500) / 3;
  if (avg > 0.1) return 'Wall Street closed higher overnight — a supportive signal for today’s open.';
  if (avg < -0.1) return 'Wall Street closed lower overnight — a cautious signal for today’s open.';
  return 'Wall Street closed roughly flat overnight.';
}

async function latestPublishedDay(): Promise<Day | null> {
  let files: string[];
  try {
    files = await readdir(DAYS_DIR);
  } catch {
    return null;
  }
  const dayFiles = files.filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  for (let i = dayFiles.length - 1; i >= 0; i--) {
    const raw = await readFile(path.join(DAYS_DIR, dayFiles[i]), 'utf-8');
    const day: Day = JSON.parse(raw);
    if (day.marketOpen && day.nifty) return day;
  }
  return null;
}

/** Data-only day-JSON (no oneLiner / yourTake yet — those come from the AI step). */
export type AssembledDay = Omit<Day, 'oneLiner' | 'yourTake'>;

export async function assembleDay(dateStr: string): Promise<AssembledDay> {
  const { marketOpen, reason } = getMarketOpenInfo(dateStr);

  if (!marketOpen) {
    const last = await latestPublishedDay();
    return {
      date: dateStr,
      marketOpen: false,
      nifty: null,
      fever: null,
      flows: null,
      usMarket: null,
      news: [],
      deskNote: null,
      closedInfo: last
        ? {
            reason: reason ?? 'Market closed',
            lastCloseDate: last.date,
            lastClose: last.nifty!.close,
            lastCloseChangePct: last.nifty!.changePct,
            resumesText: resumesText(dateStr),
          }
        : null,
      community: { enabled: false },
    };
  }

  const [nifty, fever, flows, usMarket, news] = await Promise.all([
    fetchNifty(dateStr),
    fetchFever(dateStr),
    fetchFlows(dateStr),
    fetchUsMarket(dateStr),
    fetchNews(dateStr),
  ]);

  return {
    date: dateStr,
    marketOpen: true,
    nifty,
    fever: fever ? { ...fever, note: feverNote(fever) } : null,
    flows: flows ? { ...flows, line: flowsLine(flows), extra: null } : null,
    usMarket: usMarket ? { ...usMarket, line: usMarketLine(usMarket) } : null,
    news,
    deskNote: getDeskNote(dateStr),
    closedInfo: null,
    community: { enabled: false },
  };
}
