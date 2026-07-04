# agent-notes.md — state of the project & known issues

For any agent (or human) picking this project up. Read `CLAUDE.md` first for the golden rules; this file is the honest status report: what's verified, what isn't, and the traps.

Last updated: 2026-07-04 (Phase 1 pipeline build + dirty-checkout hardening fix).

## Where we are

- **Phase 0 (static template): done and live** at https://niftyfiftyone.pages.dev/ — Cloudflare Pages auto-deploys on push to `main` of https://github.com/varunnkrishna/niftyfiftyone.
- **Phase 1 (automated pipeline): code complete, partially verified.** Everything lives in `pipeline/`. See the verification matrix below before trusting any of it in production.
- **Phase 2 (community): not started.** Do not start it until Phase 1 has run unattended for a while.

## How to run the pipeline

```sh
npm run pipeline:dry-run                     # today (IST), prints JSON, writes nothing
npm run pipeline:dry-run -- --date=2026-07-03  # any specific date
npm run pipeline                             # real run: writes content/days/<date>.json, commits, pushes
```

- Needs `ANTHROPIC_API_KEY` (put it in `.env` — see `.env.example`; the npm scripts load `.env` via Node's `--env-file-if-exists`).
- Needs Node ≥ 22.12 and a full `npm install` — **`tsx` is a devDependency but is required at pipeline runtime**, so don't install with `--omit=dev` on the host that runs the nightly job.
- Typecheck (there's no `astro check` installed; `npx tsc` alone trips on the project tsconfig):
  ```sh
  npx tsc --noEmit --skipLibCheck --ignoreConfig --jsx react-jsx --moduleResolution bundler \
    --module esnext --target es2023 --lib es2023 --types node --esModuleInterop \
    pipeline/*.ts pipeline/fetch/*.ts content/schema.ts
  ```

## Verification matrix (as of 2026-07-04)

| Piece | Status |
|---|---|
| Fetchers (Yahoo Nifty daily + 5m intraday, Yahoo India VIX, NSE FII/DII, Yahoo US indices, RSS news) | ✅ Tested against live data on 2026-07-03; all returned clean results |
| Assembler (open day + closed day) | ✅ Tested live; closed-day state correctly reads the last published day file |
| Calendar / desk-note rules (weekend, holiday, Tuesday weekly expiry) | ✅ Unit-tested by hand for several dates |
| Safety gate (corrupted `changePct=30` → HOLD; injected "buy/target" text → lint-fail; clean pass) | ✅ Tested with fixtures |
| `run.ts` orchestration (closed-day path, arg parsing, dry-run, exit-code-on-HOLD) | ✅ Dry-run tested for closed days |
| **AI draft step (`ai-draft.ts`)** | ⚠️ **Never executed against a real API key.** Type-checked and written per current Anthropic SDK docs (`messages.parse` + `zodOutputFormat`, model `claude-opus-4-8`), but the first live run should be a `pipeline:dry-run` with a key set, watched closely. |
| Full open-day end-to-end (fetch → AI → gate → write) | ⚠️ Blocked on the same missing API key |
| Pipeline-authored commit triggering Cloudflare deploy | ⚠️ Not yet confirmed (should work — same push path as manual commits) |
| n8n wiring | ❌ Not done; it's external to this repo. Checklist in `docs/n8n-setup.md`. |

## Known issues & traps (fix or be aware before going fully live)

1. **The current `content/days/*.json` files are fabricated Phase 0 samples, not real market data.** E.g. `2026-07-03.json` says close 24,310; the real close was 24,270.85. They exist to exercise the template (down-day, up-day, partial-data, closed states). **Before announcing the site, replace or delete them** — either regenerate real days via the pipeline or accept that pre-launch archive pages show sample data. Do not treat them as ground truth.

2. **The NSE holiday calendar is hardcoded for 2026 only** (`pipeline/calendar.ts`, `NSE_HOLIDAYS_2026`). A 2027 holiday will be treated as a trading day: the pipeline will run, Yahoo will have no data for that date, and the gate will HOLD — it fails closed, but it will page the owner for nothing. **Refresh the list every December** from nseindia.com → exchange-communication-holidays, and keep the "Muhurat trading" day marked closed.

3. **Weekly expiry rule assumes Tuesday.** NSE moved Nifty weekly expiry from Thursday to Tuesday effective 2025-09-01 (`weeklyExpiryForWeekOf` in `calendar.ts`). If SEBI/NSE reshuffles expiry days again, the desk-note rule silently gives wrong notes — check circulars if expiry-related copy looks off.

4. **All market-data endpoints are unofficial and can break silently:**
   - Yahoo Finance chart API (`query1.finance.yahoo.com/v8/finance/chart/...`) for Nifty (`^NSEI`), India VIX (`^INDIAVIX`), and US indices. No auth today; Yahoo has historically added and removed anti-bot measures. All requests send a browser User-Agent.
   - Yahoo keeps ~60 days of 5-minute candles — re-running the pipeline for an old date degrades to the interpolated OHLC-only chart (see next item).
   - NSE FII/DII (`nseindia.com/api/fiidiiTradeReact`) responded without session cookies when tested, but NSE APIs are known to intermittently demand a cookie-priming request (hit the homepage first) or block non-browser clients. If flows come back null every night, this is the first suspect. Missing flows is non-fatal by design (block hides).

5. **Intraday fallback fabricates chart texture.** If Yahoo 5m data is thin (<12 points), `fetch/nifty.ts` interpolates a smooth 13-point line through open/high/low/close so the schema's `intraday.min(12)` holds. The line shape and the high/low *times* in that mode are guesses, not data. Fine as a degraded state; don't present those times as facts anywhere new.

6. **`dayHigh`/`dayLow` come from 5-minute closes,** not official tick data, so they can differ slightly (a few points) from NSE's official day high/low. Acceptable for an editorial recap; don't use them for anything precision-sensitive.

7. **News sources are effectively two feeds.** Of the configured RSS feeds (`fetch/news.ts`), Economic Times and Livemint work; Moneycontrol's feed is stale (last item 2024 — the 30-hour freshness filter correctly excludes it, so it contributes nothing); Business Standard returns 403 and Reuters' public RSS is dead, so neither is configured. If ET or Livemint change their feed URLs, the news block will quietly shrink or vanish (non-fatal by design).

8. ~~`run.ts` pushes to whatever branch is checked out~~ **Fixed 2026-07-04.** `run.ts` now refuses to run (HOLDs) if `git status --porcelain` is non-empty at startup, before any fetch/AI work — a dirty nightly-host checkout can no longer get swept into the pipeline's commit. Git calls also now pass an explicit `cwd` (repo root) and push to `origin HEAD` explicitly rather than assuming the process's cwd and current branch tracking. The nightly host still needs: a clean checkout of `main`, git identity configured, and push credentials on the remote.

9. **The AI model/prompt contract:** only `oneLiner` and `yourTake.{body,takeaway,explainer}` are AI-generated. Everything else (fever note, flows line, US market line) is deterministic template copy in `assemble.ts`. If tone tuning is requested, the levers are `pipeline/prompts/your-take.md` (AI fields) and the small copy functions in `assemble.ts` (everything else) — don't add new AI-generated fields without extending the safety gate.

10. **Language lint is a blunt regex list** (`safety-gate.ts`). It will false-positive on innocent uses ("buyers", no — `\bbuy\b` won't match "buyers"; but "sell-off" → `\bsell\b` **will** match). A false positive costs one regeneration and, if repeated, a HOLD — annoying but safe. If HOLDs recur on innocent text, tune the regexes rather than removing them.

## What "next" looks like

1. Set `ANTHROPIC_API_KEY` in `.env`, run `npm run pipeline:dry-run` on a trading day, and eyeball the generated `oneLiner`/`yourTake` against the golden rules.
2. Do one real `npm run pipeline` run on a trading-day evening; confirm the commit lands and Cloudflare deploys the page.
3. Decide what to do with the fabricated sample day files (issue 1).
4. Wire n8n per `docs/n8n-setup.md`.
5. Only after several clean unattended nights: consider Phase 2.
