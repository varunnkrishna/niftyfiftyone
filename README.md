# niftyfiftyone.com

One index. Explained every evening.

A fully-automated daily recap of the Nifty 50 for beginner Indian traders. Each evening a pipeline pulls the day's data, drafts a plain-language explanation, runs it through a safety gate, and publishes a single calm editorial page — with no daily human effort.

## Read the docs in this order
1. **CLAUDE.md** — golden rules + stack. Read every session.
2. **docs/requirements.md** — what the product must do (functional + non-functional), and the MVP boundary.
3. **docs/design.md** — architecture, the day-JSON schema, the nightly pipeline, the safety gate, and how states are handled.
4. **docs/data-sources.md** — where each piece of data comes from, timing, caveats, and fallbacks.
5. **docs/ui-spec.md** — the approved page design, block by block, with component names and data bindings.
6. **docs/build-plan.md** — the ordered execution runbook. Build strictly in this order.

## Quick start (Phase 0)
```bash
npm create astro@latest niftyfiftyone
cd niftyfiftyone
npx astro add tailwind react
# then build the blocks per docs/ui-spec.md against one sample day file
```
Deploy the static site to Cloudflare Pages before writing any automation.

## Phases at a glance
- **Phase 0 — Static template.** The page + all four states, rendered from one hardcoded sample day. Deployed. No data, no AI, no backend.
- **Phase 1 — The automated engine.** Data fetchers → AI draft → safety gate → daily JSON committed → auto-deploy. This is the real product.
- **Phase 2 — The room (community).** Collective mood pulse + short notes on Supabase. Later, only after Phase 1 ships.
