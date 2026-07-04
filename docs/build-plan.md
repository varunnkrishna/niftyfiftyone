# build-plan.md

Execute strictly in order. Do not start a phase until the previous phase's **acceptance criteria** pass. Each task is small enough to verify.

---

## Phase 0 — Static template (build this first, ship it)
Goal: the whole page and all its states, rendered from one hardcoded sample day. No data fetching, no AI, no backend.

- [ ] Scaffold Astro + Tailwind + React island support.
- [ ] Create `content/schema.ts` — the day-JSON schema (zod) and Astro content collection over `content/days/*.json`.
- [ ] Add two sample files: `content/days/2026-07-01.json` (a **down-day**, from `design.md`) and a second **up-day** sample (flip the sign and rewrite copy positively) to prove the palette flips.
- [ ] Build `src/styles/tokens.css` — palette, serif/sans type, spacing per `ui-spec.md`.
- [ ] Build each block component in `src/components/blocks/` per `ui-spec.md`. Bind to props; hide optional blocks when their data is null.
- [ ] Build `NiftyChart` as a build-time SVG generator from `nifty.intraday` (thick dark line, area fill, prev-close dashed line, markers). This is the hero — get it right.
- [ ] `src/pages/index.astro` renders the latest day; `src/pages/[date].astro` renders any day; both use the block components.
- [ ] Implement the three special states: market-closed page, partial-data (drop a couple of optional fields in a test file and confirm nothing breaks), and the community empty-state placeholder.
- [ ] Deploy to Cloudflare Pages via git push.

**Acceptance criteria (Phase 0):**
- The live URL shows the down-day and up-day samples correctly, colours flip on sign.
- Removing `fever`, `flows`, `usMarket`, or `news` from a sample file hides that block cleanly; removing `nifty` yields the hold/closed behaviour (for now, just the closed state).
- The chart is visibly the focal point on both mobile and desktop.
- Matches the approved mockup; reads as a calm editorial page, not a terminal.

---

## Phase 1 — The automated engine
Goal: produce the day-JSON automatically each evening and publish, with the safety gate. This is the real product.

- [x] `pipeline/fetch/` — one fetcher per source (Nifty OHLC + intraday, India VIX, FII/DII, US market, news RSS) per `data-sources.md`. Cache raw responses per day. Keep keys in env.
- [x] Assembler — combine fetched data into the day-JSON shape (data fields only).
- [x] `pipeline/prompts/your-take.md` — the guarded prompt (facts confident, causation hedged, one takeaway, hard bans) per `design.md`.
- [x] AI step — call the Anthropic API with the assembled data + headline titles; parse strict JSON into `oneLiner` + `yourTake`. (Code complete and type-checked; not yet exercised against a real API key — see note below.)
- [x] `pipeline/safety-gate.ts` — implement every presence / sanity / language-lint / news-url check in `design.md`. Return either a validated JSON or a HOLD with reason.
- [x] Rule engine for `deskNote` (start with just the expiry-tomorrow rule) and `marketOpen` (holiday calendar + weekend).
- [x] `pipeline/run.ts` — the nightly entrypoint: fetch → assemble → AI → safety gate → on pass write `content/days/YYYY-MM-DD.json`, commit, push; on HOLD, alert and do nothing.
- [ ] Wire n8n: schedule `run.ts` for the evening (late enough for FII/DII where possible); route HOLD alerts to the owner (email/Telegram). Setup checklist written in `docs/n8n-setup.md` — actual n8n wiring is the owner's action.
- [ ] Confirm Cloudflare Pages auto-deploys on the pipeline's push. Not yet confirmed with a real automated commit.

**Acceptance criteria (Phase 1):**
- Running `run.ts` for a real trading day produces a correct, published page with zero manual steps.
- A deliberately corrupted input (e.g. `changePct` = 30, or a "buy XYZ target 25000" injected into the draft) triggers HOLD and does **not** deploy.
- Missing FII/DII at run time publishes the page with the flows block hidden, not a broken layout.
- Editing a published day's JSON and pushing updates that page (manual-correction path works).

---

## Phase 2 — The room (community)
Goal: the collective mood pulse + short notes. Only after Phase 1 is stable.

- [ ] Supabase project: tables for daily pulse taps and short notes; Google login; basic rate-limit / length limits.
- [ ] React island in the `Community` block: one-tap mood (rode the trend / got trapped / stayed out / sold premium) + optional one-line note; realtime aggregate ("58% felt trapped"); notes feed.
- [ ] Empty and populated states wired to real data; light moderation (hide/flag) and structured taps to resist spam.
- [ ] Gate posting behind login; keep the rest of the page fully static.

**Acceptance criteria (Phase 2):**
- A logged-in user can tap a mood + leave a short note; the aggregate updates live.
- Logged-out visitors see the aggregate and notes but cannot post.
- The daily static page still renders and deploys independently of the community backend being up.

---

## Definition of done (MVP = Phase 0 + Phase 1)
A trading day passes with no human involvement: data is fetched, the take is drafted and safety-checked, the page publishes and deploys automatically, and it reads clearly for a beginner — while a bad-data day safely holds instead of publishing.
