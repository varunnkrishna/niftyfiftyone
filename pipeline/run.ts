import { execFileSync, execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assembleDay } from './assemble';
import { draftYourTake } from './ai-draft';
import { applySafetyGate } from './safety-gate';
import { daySchema } from '../content/schema';

const REPO_ROOT = path.join(import.meta.dirname, '..');
const DAYS_DIR = path.join(REPO_ROOT, 'content', 'days');
const IST_OFFSET_MIN = 5 * 60 + 30;

function todayIST(): string {
  const now = new Date(Date.now() + IST_OFFSET_MIN * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

function parseArgs(argv: string[]): { date: string; dryRun: boolean } {
  let date = todayIST();
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else if (arg.startsWith('--date=')) date = arg.slice('--date='.length);
  }
  return { date, dryRun };
}

function hold(reason: string): never {
  console.error(`HOLD: ${reason}`);
  process.exit(1);
}

/** A dirty checkout risks `git commit`/`git push` sweeping up unrelated changes
 * on the nightly host. Fail fast, before doing any fetch/AI work. */
function assertCleanWorkingTree(): void {
  const output = execSync('git status --porcelain', { cwd: REPO_ROOT }).toString();
  if (output.trim().length > 0) {
    hold(`working tree is not clean, refusing to commit/push:\n${output}`);
  }
}

async function main() {
  const { date, dryRun } = parseArgs(process.argv.slice(2));
  console.log(`Running pipeline for ${date}${dryRun ? ' (dry run)' : ''}`);

  if (!dryRun) assertCleanWorkingTree();

  const assembled = await assembleDay(date);

  let gateResult;
  if (!assembled.marketOpen) {
    gateResult = applySafetyGate(assembled, { oneLiner: '', body: '', takeaway: '', explainer: null });
  } else {
    const draft = await draftYourTake(assembled);
    gateResult = applySafetyGate(assembled, draft);

    if (gateResult.status === 'lint-fail') {
      console.warn(`Language lint failed (${gateResult.matches.join(', ')}); regenerating once with a stricter instruction`);
      const retryDraft = await draftYourTake(
        assembled,
        'Your previous draft contained advice, prediction, or promotional language that is strictly banned.',
      );
      gateResult = applySafetyGate(assembled, retryDraft);
      if (gateResult.status === 'lint-fail') {
        hold(`language lint failed twice: ${gateResult.matches.join(', ')}`);
      }
    }
  }

  if (gateResult.status === 'hold') {
    hold(gateResult.reason);
  }
  if (gateResult.status !== 'pass') {
    hold('unexpected safety gate result');
  }

  const day = daySchema.parse(gateResult.day);
  const filePath = path.join(DAYS_DIR, `${date}.json`);

  if (dryRun) {
    console.log(JSON.stringify(day, null, 2));
    console.log(`Dry run: would write ${filePath}`);
    return;
  }

  await mkdir(DAYS_DIR, { recursive: true });
  await writeFile(filePath, JSON.stringify(day, null, 2) + '\n');
  console.log(`Wrote ${filePath}`);

  const relPath = path.relative(REPO_ROOT, filePath);
  const gitOpts = { cwd: REPO_ROOT, stdio: 'inherit' as const };
  execFileSync('git', ['add', relPath], gitOpts);
  execFileSync('git', ['commit', '-m', `Publish ${date}`], gitOpts);
  execFileSync('git', ['push', 'origin', 'HEAD'], gitOpts);
  console.log(`Committed and pushed ${date}`);
}

main().catch((err) => {
  console.error('Pipeline failed with an unexpected error:');
  console.error(err);
  process.exit(1);
});
