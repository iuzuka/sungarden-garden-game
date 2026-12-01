// Sungarden — entry point (Node 22, standard library only).
//
// The game lives in game/ beside this file as plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and
// no network request). This program hands the game in: it copies game/ and
// screenshots/ into the output directory and writes dossier.json there with
// the vendored make.fun library, so the judge can read the game from the
// screenshots and an outline of its source.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice and both runs must write the same bytes, so every
// step below is deterministic: plain copies and a dossier built from the
// files as they stand, nothing stamped with a time or a random value.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files, in all, or a path under game/ over 1000 bytes: game/ counts
// beside /output's own 1000-entry cap, its screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function groupCounts(n: number): string {
  return n.toLocaleString('en-US');
}

function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function listEntries(path: string, shown: string, problems: string[]): { name: string; isDirectory: boolean; isFile: boolean }[] {
  try {
    return readdirSync(path, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory(),
      isFile: entry.isFile(),
    }));
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

function statOf(path: string): { isDirectory: boolean; isFile: boolean; size: number } {
  const st = lstatSync(path);
  return { isDirectory: st.isDirectory(), isFile: st.isFile(), size: st.size };
}

// Walk the game tree the way buildDossier walks it and note every refusal,
// one line each. A cap problem names the path and the measured count or size;
// any other broken rule names the file and what is wrong with it.
function gameProblems(dir: string, root: 'game' | 'app', problems: string[]): void {
  const treeDir = join(dir, root);
  const maxEntries = (caps as unknown as Record<string, number | undefined>)[`${root}_max_files`] ?? Infinity;
  const maxTreeBytes = (caps as unknown as Record<string, number | undefined>)[`${root}_max_bytes`] ?? Infinity;
  const maxPathBytes = (caps as unknown as Record<string, number | undefined>)[`${root}_path_max_bytes`] ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) {
    problems.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
    return;
  }
  const files: { path: string; bytes: number }[] = [];
  const directories: string[] = [];
  const tooLong: string[] = [];
  const underTop = new Map<string, number>();
  let entries = 0;
  const walk = (rel: string): void => {
    const shown = rel === '' ? `${root}/` : `${root}/${rel}/`;
    for (const entry of listEntries(rel === '' ? treeDir : join(treeDir, rel), shown, problems)) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(path) > maxPathBytes) {
        tooLong.push(`dossier cap: ${root}/${path} is a path of ${groupCounts(Buffer.byteLength(path))} bytes (max ${groupCounts(maxPathBytes)})`);
      }
      entries += 1;
      const top = path.split('/')[0]!;
      const st = statOf(join(treeDir, path));
      if (st.isDirectory) {
        directories.push(path);
        walk(path);
      } else if (st.isFile()) {
        files.push({ path, bytes: st.size });
      } else {
        problems.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
      }
      if (rel !== '') underTop.set(top, (underTop.get(top) ?? 0) + 1);
    }
  };
  walk('');
  problems.push(...tooLong.slice(0, 5));
  if (tooLong.length > 5) problems.push(`dossier cap: ... and ${groupCounts(tooLong.length - 5)} more paths under ${root}/ over ${groupCounts(maxPathBytes)} bytes`);
  if (entries > maxEntries) {
    const most = [...underTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${groupCounts(count)})`);
    problems.push(`dossier cap: ${root}/ has ${groupCounts(entries)} files and directories (max ${groupCounts(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
  }
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  if (total > maxTreeBytes) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((file) => `${root}/${file.path} (${groupCounts(file.bytes)} bytes)`);
    problems.push(`dossier cap: ${root}/'s files come to ${groupCounts(total)} bytes (max ${groupCounts(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
  }
  const index = files.find((file) => file.path === 'index.html');
  if (directories.includes('index.html')) {
    problems.push(`dossier: ${root}/index.html is a directory, not the page`);
  } else if (index === undefined) {
    problems.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: ${root}/index.html is ${groupCounts(index.bytes)} bytes (max ${groupCounts(INDEX_HTML_MAX_BYTES)})`);
  }
}

const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function firstEightBytes(path: string): Buffer {
  const head = Buffer.alloc(8);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return head;
}

// The screenshots buildDossier reads, in name order, with the same refusals
// it would make: too many, a bad name, one over the byte cap, or a file that
// is neither a PNG nor a JPEG. A file such as shots.json belongs beside
// screenshots/, never inside it.
function shotProblems(dir: string, problems: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const shots = listEntries(shotsDir, 'screenshots/', problems)
    .filter((entry) => entry.isFile && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${groupCounts(shots.length)} files (max ${groupCounts(maxShots)}): ${shots.join(', ')}`);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!SHOT_NAME.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${groupCounts(bytes)} bytes (max ${groupCounts(maxShotBytes)})`);
    const head = firstEightBytes(path);
    if (!head.equals(PNG_MAGIC) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

function allRefusals(dir: string, root: 'game' | 'app'): string[] {
  const found: string[] = [];
  try {
    gameProblems(dir, root, found);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still
    // name what it refused.
  }
  try {
    shotProblems(dir, found);
  } catch {
    // Same as above: fall through to buildDossier's own words.
  }
  return found;
}

// What this program prints on stderr when buildDossier refuses: every
// refusal the checks above find, then buildDossier's own words.
function refusalReport(dir: string, root: 'game' | 'app', err: Error): string {
  const found = allRefusals(dir, root);
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(outDir, 'game', err));
  process.exitCode = 1;
}
