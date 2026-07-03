# ui-spec.md

The approved design (matches the reviewed Claude Design mockup). Build each block as a component in `src/components/blocks/`, bound to the day-JSON. **Match the mockup; when unsure, prefer restraint.**

## Design tokens (`src/styles/tokens.css`)
- **Background:** near-parchment / warm off-white. Not pure white.
- **Text:** near-black for primary, muted grey for secondary/labels.
- **Accents (max two visible per page):**
  - *Down / negative:* muted coral/terracotta.
  - *Up / positive:* muted green.
  - Accent colour appears on **only** the two things that carry meaning that day: **Market fever** and **Your take**. Everything else (impact tags, small markers, secondary numbers) is neutral grey. Up/down sign colours the change figure and the chart close marker only.
- **Type:** clean sans for data/numbers; a **serif for the editorial voice** (one-liner, Your take). 
- **Surfaces:** hairline dividers and whitespace over boxes. Only Market fever and Your take get a soft filled card.
- Flat. No heavy shadows, glows, or gradients.

## Layout
- **Mobile (primary):** single column, blocks in the order below.
- **Desktop:** editorial bento — Header + one-liner full width; **Nifty chart** spans wide (make it tall — it is the hero); **Market fever** + **Foreign vs local** paired row; **US market** + **News** row; **Your take** full-width band; **Community** set apart below.

## Blocks (in order)

### `Header` ← `date`, `nifty.close/changePct/changePts`, `nifty.closeTime`
Wordmark `niftyfiftyone` (`.com` lighter). Close big; change coloured by sign; date + close time small.

### `OneLiner` ← `oneLiner`
Single serif sentence directly under the header. The payoff for people who won't scroll.

### `NiftyChart` ← `nifty.intraday`, `open`, `dayHigh/Time`, `prevClose`, `close` — **THE HERO**
Static SVG intraday line generated at build time. Thick, dark line with a subtle area fill beneath. Dashed previous-close reference line. Small labels: open, day's high (+time), yesterday's close, close (close marker coloured by sign). Tallest element on the page. No indicators, no candles.

### `MarketFever` ← `fever` — *accent block*
Big word for the level (**Calm → Warm → Hot → Feverish**) with a segmented scale beneath showing where today sits, the VIX number + change, and one plain sentence. Hide if `fever` is null.

### `MoneyFlow` ← `flows` — *"Who's buying today — foreign vs local"*
Diverging / tug-of-war bar: **Foreign money flow (FII)** one side, **Domestic money (DII)** the other, sized by amount and coloured by direction. Below: the net line and the one interpretation sentence (`flows.line`). If foreign led, a small neutral tag like "Foreign selling drove it" — **never "won"**. Hide if `flows` is null.

### `UsMarket` ← `usMarket` — "Last night on Wall Street"
Compact strip: Dow / Nasdaq / S&P with direction + %, then the one "so India opened…" line. Small, supporting. Hide if null.

### `News` ← `news[]` — "News that moved the Nifty"
3–4 rows: headline + source tag + small impact marker (down / watch / up), whole row links out (`target="_blank" rel="noopener"`). Title + source only, no body. Hide block if empty.

### `YourTake` ← `yourTake` — *accent block, the differentiator*
Full-width editorial band, serif voice. Short paragraph (`body`) ending in the bolded `takeaway`. A small lighter `explainer` line beneath for any jargon. Calm, human, teacherly.

### `DeskNote` ← `deskNote` (nullable)
Small labelled note ("From the desk"). Render only if non-null. Rule-triggered, never daily-authored.

### `Community` ← `community` — **Phase 2, placeholder in MVP**
Show the block with a "coming soon" tag and the **empty state**: the one-tap options (rode the trend / got trapped / stayed out / sold premium) rendered but inert, and "Be the first to share how today felt." Do **not** make it look live in MVP.

### `Footer`
Tagline "One index. Explained every evening." + "Educational, not advice. No predictions, no tips."

## States to implement
- **Down-day / up-day:** palette flips on `changePct` sign — verify green reads properly on an up-day.
- **Market closed** (`marketOpen:false`): calm "Markets were closed today" page; last close + when trading resumes; skip all data blocks.
- **Partial data:** any optional block hidden cleanly when its data is null; layout must not break.
