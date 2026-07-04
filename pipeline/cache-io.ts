import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CACHE_ROOT = path.join(import.meta.dirname, 'cache');

/** Cache a raw fetched response per day so a re-run or manual fix doesn't re-hit every source. */
export async function cacheRaw(dateStr: string, name: string, data: unknown): Promise<void> {
  const dir = path.join(CACHE_ROOT, dateStr);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${name}.json`), JSON.stringify(data, null, 2));
}
