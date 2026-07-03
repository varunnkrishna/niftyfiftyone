# design.md

## Architecture in one line
A nightly pipeline writes one JSON file per day into the repo; Astro statically renders a page from each file; Cloudflare Pages auto-deploys on push. No runtime server for the MVP.

```
[cron ~6:30pm IST]
      │
      ▼
 fetch data ──► assemble day JSON ──► AI draft (Your take + one-liner)
      │                                      │
      ▼                                      ▼
 (Nifty, VIX, FII/DII,                 SAFETY GATE ──fail──► HOLD + alert (no deploy)
  US mkt, headlines)                         │pass
                                             ▼
                              write content/days/YYYY-MM-DD.json
                                             │
                                             ▼
                              git commit + push  ──►  Cloudflare Pages builds & deploys
```

The human never sits in this loop on a normal day. Their levers are: editing the n8n workflow / prompt, or editing a day's JSON after the fact.

---

## Stack and why
- **Astro** — content-first, ships static HTML by default (fast + SEO, which matters for "nifty today" search traffic), and supports React islands so the Phase 2 community widget can be interactive without making the whole page a SPA.
- **Tailwind + design tokens** — utility speed, but the editorial palette, spacing, and type live in a small tokens layer so the "calm magazine" look is centralized and easy to tune.
- **Cloudflare Pages** — free static hosting, git-push deploys, already in the owner's toolkit.
- **n8n** — the owner already runs it; ideal for the scheduled fetch → API → commit flow.
- **Anthropic API (Claude)** — drafts the two generated fields only.
- **Supabase** — Phase 2 only (Postgres + auth + realtime for the mood pulse).

---

## The day-JSON: the single source of truth
Every page renders from one file. This schema is the contract between the pipeline and the UI.

```jsonc
{
  "date": "2026-07-01",
  "marketOpen": true,

  "nifty": {                       // REQUIRED. If absent → hold whole page.
    "close": 23995,
    "changePct": -0.6,
    "changePts": -142,
    "prevClose": 24137,
    "open": 24190,
    "dayHigh": 24215,
    "dayHighTime": "10:02",
    "dayLow": 23980,
    "closeTime": "15:30",
    "intraday": [                  // for the hero line; ≥ 12 points expected
      { "t": "09:15", "p": 24190 },
      { "t": "10:02", "p": 24215 }
      // ...through 15:30
    ]
  },

  "oneLiner": "A gap-up faded all day into a red close — a classic expiry-week trap.",

  "fever": {                       // optional block; hide if null
    "vix": 14.2, "vixChangePct": 8,
    "level": "Warm",               // Calm | Warm | Hot | Feverish
    "trend": "rising",
    "note": "Nerves ticking up — options are getting pricier."
  },

  "flows": {                       // optional; FII/DII often publish later in the evening
    "fii": -2340, "dii": 1890, "net": -450,
    "line": "Foreign investors pulled harder — that's your down day.",
    "extra": "FIIs also added short futures"
  },

  "usMarket": {                    // optional
    "dow": -0.4, "nasdaq": -0.7, "sp500": -0.5,
    "line": "Wall Street closed lower on Fed comments, so India opened cautious."
  },

  "news": [                        // optional; drop items lacking url; hide block if empty
    { "title": "Fed signals rates stay higher for longer",
      "source": "Reuters", "url": "https://...", "impact": "down", "tag": "markets" }
  ],

  "yourTake": {                    // REQUIRED for a normal day; safety-gated
    "body": "A gap-up isn't a green light. Buyers chased the open, then watched it fade...",
    "takeaway": "wait for the opening range to hold before you trust the direction.",
    "explainer": "New here? Opening range = where the index trades in the first 15 minutes."
  },

  "deskNote": null,                // string only if a rule fires (e.g. expiry tomorrow)

  "community": { "enabled": false } // Phase 2
}
```

The colour direction is derived, not stored: `changePct < 0` → down palette, `> 0` → up palette. The generator must produce copy that reads correctly for whichever way the day went.

---

## The safety gate (enforced in code, before publish)
Run these checks after assembling the JSON. Any HOLD stops the deploy and alerts the owner.

**Presence**
- `nifty.close`, `changePct`, and `intraday` (≥ ~12 points) present → else **HOLD**.
- `yourTake.body` + `takeaway` present → else **HOLD**.

**Sanity**
- `|changePct|` ≤ 8 (beyond index circuit limits is almost certainly bad data) → else **HOLD**.
- `fever.vix` within 5–90, else drop the fever block (don't hold).
- `|flows.fii|`, `|flows.dii|` within ±50,000 cr, else drop flows block.

**Language lint on generated text (`oneLiner`, `yourTake`)** — reject if it contains advice/prediction patterns, e.g.: `buy`, `sell`, `target`, `will hit`, `going to`, `guaranteed`, `sure shot`, `tip`, `recommend`, `should buy/sell`, `book profit`. On failure: regenerate once with a stricter instruction; if still failing → **HOLD**.

**News** — each item must have a valid `url`; drop those without one; if zero valid items remain, hide the news block (don't hold the page).

**Market closed** — if `marketOpen` is false, skip all data requirements and render the closed state.

---

## States (all must be designed and handled)
1. **Normal day** — down-day and up-day; palette flips on `changePct` sign.
2. **Market closed** — calm holiday page; shows last close + when trading resumes.
3. **Partial data** — fever / flows / usMarket / news are independently hideable. Layout must not break with any subset missing.
4. **Community** — empty and populated (Phase 2).

---

## The AI generation step (Phase 1)
Only two fields are generated: `oneLiner` and `yourTake`. Everything else is data.

**Inputs to the prompt:** the assembled numeric data (close, change, open/high/low, VIX, FII/DII, US market) + the day's headline titles.

**System prompt shape (implement in `pipeline/`):**
- Role: explain today's Nifty move to a beginner, calmly and plainly.
- Confident on facts (the numbers). Hedge on causation — attribute to headlines as *context* ("markets were weak amid…"), never assert "the market fell because of X".
- Exactly one takeaway. Define any jargon inline.
- **Hard bans:** no predictions, no price targets, no buy/sell/hold, no tips. (The safety gate double-checks this.)
- Output strict JSON: `{ "oneLiner": "...", "body": "...", "takeaway": "...", "explainer": "..." }` and nothing else.

Keep the prompt in a versioned file (`pipeline/prompts/your-take.md`) so tuning it is the owner's main lever.

---

## Directory structure
```
niftyfiftyone/
├── CLAUDE.md
├── docs/                      # these documents
├── content/
│   ├── schema.ts              # Astro content collection + zod schema for the day-JSON
│   └── days/
│       └── 2026-07-01.json    # one file per day (source of truth)
├── src/
│   ├── components/blocks/     # Header, OneLiner, NiftyChart, MarketFever,
│   │                          #   MoneyFlow, UsMarket, News, YourTake,
│   │                          #   DeskNote, Community, Footer
│   ├── styles/tokens.css      # palette, type, spacing (the editorial look)
│   ├── pages/index.astro      # latest day
│   └── pages/[date].astro     # archive page per day
└── pipeline/                  # Phase 1: fetchers, ai draft, safety gate, entrypoint
    ├── fetch/
    ├── prompts/your-take.md
    ├── safety-gate.ts
    └── run.ts                 # called nightly by n8n
```
