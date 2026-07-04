import type { AssembledDay } from './assemble';
import type { Draft } from './ai-draft';
import type { Day } from '../content/schema';

const MAX_ABS_CHANGE_PCT = 8;
const VIX_MIN = 5;
const VIX_MAX = 90;
const MAX_ABS_FLOW_CR = 50000;

// Advice/prediction patterns banned from generated text, per design.md.
const BANNED_PATTERNS = [
  /\bbuy\b/i,
  /\bsell\b/i,
  /\btarget\b/i,
  /\bwill hit\b/i,
  /\bgoing to\b/i,
  /\bguaranteed\b/i,
  /\bsure shot\b/i,
  /\btip\b/i,
  /\brecommend(s|ed|ing)?\b/i,
  /\bshould buy\b/i,
  /\bshould sell\b/i,
  /\bbook profit\b/i,
];

export function lintText(text: string): string[] {
  return BANNED_PATTERNS.filter((p) => p.test(text)).map((p) => p.source);
}

function lintDraft(draft: Draft): string[] {
  const fields = [draft.oneLiner, draft.body, draft.takeaway, draft.explainer ?? ''];
  return fields.flatMap((f) => lintText(f));
}

export type GateResult =
  | { status: 'pass'; day: Day }
  | { status: 'lint-fail'; matches: string[] }
  | { status: 'hold'; reason: string };

/** Runs every presence / sanity / language-lint / news-url check from design.md.
 * `lint-fail` is the one retryable outcome — the caller regenerates the draft
 * once with a stricter instruction and re-runs the gate; anything else on the
 * second pass (or any other status) is a HOLD. */
export function applySafetyGate(assembled: AssembledDay, draft: Draft): GateResult {
  if (!assembled.marketOpen) {
    return { status: 'pass', day: { ...assembled, oneLiner: null, yourTake: null } };
  }

  // Presence
  if (!assembled.nifty || assembled.nifty.intraday.length < 12) {
    return { status: 'hold', reason: 'nifty data missing or intraday has fewer than 12 points' };
  }
  if (!draft.body || !draft.takeaway) {
    return { status: 'hold', reason: 'yourTake.body or yourTake.takeaway missing from AI draft' };
  }

  // Sanity
  if (Math.abs(assembled.nifty.changePct) > MAX_ABS_CHANGE_PCT) {
    return { status: 'hold', reason: `|changePct| ${assembled.nifty.changePct} exceeds ${MAX_ABS_CHANGE_PCT}% sanity limit` };
  }

  let fever = assembled.fever;
  if (fever && (fever.vix < VIX_MIN || fever.vix > VIX_MAX)) {
    fever = null; // drop block, don't hold
  }

  let flows = assembled.flows;
  if (flows && (Math.abs(flows.fii) > MAX_ABS_FLOW_CR || Math.abs(flows.dii) > MAX_ABS_FLOW_CR)) {
    flows = null; // drop block, don't hold
  }

  // Language lint
  const lintMatches = lintDraft(draft);
  if (lintMatches.length > 0) {
    return { status: 'lint-fail', matches: lintMatches };
  }

  // News: drop items lacking a url (fetchNews already guarantees this), hide block if empty
  const news = assembled.news.filter((n) => Boolean(n.url));

  const day: Day = {
    ...assembled,
    fever,
    flows,
    news,
    oneLiner: draft.oneLiner,
    yourTake: { body: draft.body, takeaway: draft.takeaway, explainer: draft.explainer },
  };
  return { status: 'pass', day };
}
