# n8n-setup.md

How to wire the nightly pipeline (`pipeline/run.ts`) into the owner's existing n8n instance. This can't be configured from this repo — n8n lives in the owner's own infra — so this is the manual setup checklist.

## Workflow shape

```
[Schedule Trigger]  (cron, evening IST)
        │
        ▼
[Execute Command]  runs the pipeline in the repo checkout
        │
   exit code 0            exit code != 0
        │                       │
        ▼                       ▼
  (done — Cloudflare       [Alert node] → email / Telegram
   Pages deploys on            with the command's stderr
   the git push the             (the HOLD reason)
   pipeline just made)
```

## 1. Schedule Trigger

- Cron expression: run late enough that FII/DII provisional data is usually published (verify the typical NSE publish time — see `docs/data-sources.md`). A reasonable starting point is **19:30 IST**; tune after watching a few real runs.
- Timezone: `Asia/Kolkata`.

## 2. Execute Command node

Run from a working directory that is a clean checkout of this repo, on a branch that can push to `main` (or open a PR — see note below).

```sh
cd /path/to/niftyfiftyone && npm run pipeline
```

Environment variables the command needs (set as n8n credentials / node environment, **not** committed to the repo):

- `ANTHROPIC_API_KEY` — for the AI draft step (`pipeline/ai-draft.ts`).
- Standard git identity for the commit (`git config user.name` / `user.email`) must already be set in that checkout, or pass `-c user.name=... -c user.email=...` in the command.
- The checkout needs push access to the remote (SSH key or a token-based HTTPS remote) already configured — n8n itself doesn't need git credentials, the checkout does.

`pipeline/run.ts` (via `npm run pipeline`) does the rest: fetch → assemble → AI draft → safety gate → on pass, writes `content/days/YYYY-MM-DD.json` and runs `git add` / `git commit` / `git push` itself. On HOLD, it prints `HOLD: <reason>` to stderr and **exits with a non-zero status** — it does not write or push anything.

## 3. Routing HOLD alerts

n8n's Execute Command node reports a non-zero exit code as a node failure. Attach an **Error Trigger** (or an IF node checking `$json.exitCode !== 0` if you prefer explicit branching) that fires on failure, and route its output — include the captured stderr, which contains the `HOLD: <reason>` line — to:

- Email (n8n's Send Email node), or
- Telegram (n8n's Telegram node), whichever the owner already has configured.

No alert should fire on a normal pass — only on a non-zero exit.

## 4. Confirm Cloudflare Pages auto-deploys

This should already be true from Phase 0 (`niftyfiftyone.pages.dev` deploys on push to `main`). After the first automated run, verify the new day's page actually appears live within the usual Cloudflare Pages build time — this closes the loop from "pipeline ran" to "page is public."

## 5. Manual-correction path

If a published day's JSON needs a fix after the fact, editing `content/days/YYYY-MM-DD.json` by hand and pushing (from a normal `git` client, no n8n involved) redeploys that page — this is the documented manual-override lever from `design.md`. n8n's job is only the nightly automatic run.

## Testing before going live

Use `npm run pipeline:dry-run -- --date=YYYY-MM-DD` to run the full pipeline for any date without writing a file or touching git — useful for verifying the Execute Command node's working directory, environment variables, and exit-code handling before wiring it to a real schedule.
