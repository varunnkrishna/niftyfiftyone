import { nextTradingDay, weeklyExpiryForWeekOf } from './calendar';

/** Rule engine for deskNote. Never hand-written daily — add new rules here as
 * plain functions and call them in order; first match wins. */

function expiryTomorrowRule(todayStr: string): string | null {
  const next = nextTradingDay(todayStr);
  const expiry = weeklyExpiryForWeekOf(next);
  if (next === expiry) {
    return 'Weekly expiry is tomorrow. Option prices lose value fast on expiry day (time decay) — a common surprise for beginners.';
  }
  return null;
}

const RULES: Array<(todayStr: string) => string | null> = [expiryTomorrowRule];

export function getDeskNote(todayStr: string): string | null {
  for (const rule of RULES) {
    const note = rule(todayStr);
    if (note) return note;
  }
  return null;
}
