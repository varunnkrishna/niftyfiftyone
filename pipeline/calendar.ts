// NSE trading-day calendar: holidays, weekends, and weekly-expiry dates.
// Holiday list must be refreshed each year — verify against nseindia.com/resources/exchange-communication-holidays.

export const NSE_HOLIDAYS_2026: Record<string, string> = {
  '2026-01-15': 'Municipal Corporation Elections (Maharashtra)',
  '2026-01-26': 'Republic Day',
  '2026-03-03': 'Holi',
  '2026-03-26': 'Shri Ram Navami',
  '2026-03-31': 'Shri Mahavir Jayanti',
  '2026-04-03': 'Good Friday',
  '2026-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
  '2026-05-01': 'Maharashtra Day',
  '2026-05-28': 'Bakri Eid',
  '2026-06-26': 'Muharram',
  '2026-09-14': 'Ganesh Chaturthi',
  '2026-10-02': 'Mahatma Gandhi Jayanti',
  '2026-10-20': 'Dussehra',
  '2026-11-08': 'Diwali-Laxmi Pujan (Muhurat trading only)',
  '2026-11-10': 'Diwali-Balipratipada',
  '2026-11-24': 'Prakash Gurpurb Sri Guru Nanak Dev',
  '2026-12-25': 'Christmas',
};

function toDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toDateStr(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWeekend(dateStr: string): boolean {
  const day = toDate(dateStr).getUTCDay();
  return day === 0 || day === 6;
}

export function holidayName(dateStr: string): string | null {
  return NSE_HOLIDAYS_2026[dateStr] ?? null;
}

export function isTradingDay(dateStr: string): boolean {
  return !isWeekend(dateStr) && !holidayName(dateStr);
}

export function nextTradingDay(dateStr: string): string {
  let d = toDate(dateStr);
  do {
    d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  } while (!isTradingDay(toDateStr(d)));
  return toDateStr(d);
}

export function previousTradingDay(dateStr: string): string {
  let d = toDate(dateStr);
  do {
    d = new Date(d.getTime() - 24 * 60 * 60 * 1000);
  } while (!isTradingDay(toDateStr(d)));
  return toDateStr(d);
}

/** Nifty weekly options expiry moved from Thursday to Tuesday on 2025-09-01.
 * If the Tuesday of a given date's week is a holiday, expiry shifts to the
 * previous trading day. */
export function weeklyExpiryForWeekOf(dateStr: string): string {
  const d = toDate(dateStr);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const daysToTuesday = (2 - day + 7) % 7;
  const tuesday = new Date(d.getTime() + daysToTuesday * 24 * 60 * 60 * 1000);
  const tuesdayStr = toDateStr(tuesday);
  return isTradingDay(tuesdayStr) ? tuesdayStr : previousTradingDay(tuesdayStr);
}

export interface MarketOpenInfo {
  marketOpen: boolean;
  reason: string | null;
}

export function getMarketOpenInfo(dateStr: string): MarketOpenInfo {
  if (isWeekend(dateStr)) {
    return { marketOpen: false, reason: 'Weekend' };
  }
  const holiday = holidayName(dateStr);
  if (holiday) {
    return { marketOpen: false, reason: holiday };
  }
  return { marketOpen: true, reason: null };
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Human copy for the closed-market page, e.g. "tomorrow, 9:15am IST" or "Monday, 9:15am IST". */
export function resumesText(dateStr: string): string {
  const next = nextTradingDay(dateStr);
  const tomorrow = toDateStr(new Date(toDate(dateStr).getTime() + 24 * 60 * 60 * 1000));
  const when = next === tomorrow ? 'tomorrow' : WEEKDAY_NAMES[toDate(next).getUTCDay()];
  return `${when}, 9:15am IST`;
}
