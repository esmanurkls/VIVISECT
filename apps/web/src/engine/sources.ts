import { unzipSync } from 'fflate';

export interface SourceFile {
  path: string;
  content: string;
}

export interface Project {
  name: string;
  origin: 'github' | 'zip';
  files: SourceFile[];
  skipped: number;
}

const CODE_RE = /\.(m?js|cjs|jsx|ts|tsx|mts|cts)$/i;
const SKIP_RE = /(^|\/)(node_modules|dist|build|out|coverage|vendor|\.next|\.nuxt|\.git|\.cache|public\/assets)(\/|$)|\.min\.js$|\.d\.ts$|\.bundle\.js$/i;
export const MAX_FILES = 150;
const MAX_FILE_BYTES = 250_000;

export function isCodePath(path: string) {
  return CODE_RE.test(path) && !SKIP_RE.test(path);
}

/** Prefer source folders, then bigger files, so large repos still show their heart. */
function pick<T extends { path: string; size: number }>(items: T[]): { chosen: T[]; skipped: number } {
  const score = (p: string) => (/(^|\/)(src|lib|app|server|packages|apps)\//.test(p) ? 0 : 1) + (/test|spec|__tests__|stories/i.test(p) ? 1 : 0);
  const sorted = [...items].sort((a, b) => score(a.path) - score(b.path) || b.size - a.size);
  return { chosen: sorted.slice(0, MAX_FILES), skipped: Math.max(0, items.length - MAX_FILES) };
}

export function parseGithubUrl(input: string): { owner: string; repo: string; branch?: string; subdir?: string } | null {
  const s = input.trim().replace(/\.git$/, '');
  const short = /^([\w.-]+)\/([\w.-]+)$/.exec(s);
  if (short) return { owner: short[1], repo: short[2] };
  const m = /github\.com\/([\w.-]+)\/([\w.-]+)(?:\/tree\/([^/]+)(?:\/(.+))?)?/.exec(s);
  if (!m) return null;
  return { owner: m[1], repo: m[2], branch: m[3], subdir: m[4]?.replace(/\/$/, '') };
}

async function ghJson(url: string) {
  const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 403 || res.status === 429) throw new Error('GitHub rate limit reached (60 requests/hour without login). Try again later or upload a ZIP.');
  if (res.status === 404) throw new Error('Repository not found. Only public repositories can be loaded.');
  if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
  return res.json();
}

export async function loadGithub(input: string, onProgress?: (done: number, total: number) => void): Promise<Project> {
  const ref = parseGithubUrl(input);
  if (!ref) throw new Error('That does not look like a GitHub repository link (github.com/owner/repo).');
  const { owner, repo } = ref;
  const branch = ref.branch ?? (await ghJson(`https://api.github.com/repos/${owner}/${repo}`)).default_branch;
  const tree = await ghJson(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const blobs = (tree.tree as Array<{ path: string; type: string; size?: number }>)
    .filter((n) => n.type === 'blob' && isCodePath(n.path) && (n.size ?? 0) < MAX_FILE_BYTES)
    .filter((n) => !ref.subdir || n.path.startsWith(ref.subdir + '/'))
    .map((n) => ({ path: n.path, size: n.size ?? 0 }));
  if (blobs.length === 0) throw new Error('No JavaScript / TypeScript files found in that repository.');
  const { chosen, skipped } = pick(blobs);

  const files: SourceFile[] = [];
  let done = 0;
  const queue = [...chosen];
  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const item = queue.shift()!;
      try {
        const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${item.path.split('/').map(encodeURIComponent).join('/')}`);
        if (res.ok) files.push({ path: item.path, content: await res.text() });
      } catch {
        /* skip unreadable file */
      }
      onProgress?.(++done, chosen.length);
    }
  });
  await Promise.all(workers);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { name: `${owner}/${repo}`, origin: 'github', files, skipped };
}

export async function loadZip(file: File): Promise<Project> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const entries = unzipSync(buf, { filter: (f) => isCodePath(f.name) && f.originalSize < MAX_FILE_BYTES });
  let items = Object.entries(entries).map(([path, data]) => ({ path, size: data.length, data }));
  if (items.length === 0) throw new Error('No JavaScript / TypeScript files found in that ZIP.');
  // Strip a shared root folder (repo-main/...)
  const first = items[0].path.split('/')[0];
  if (items.every((i) => i.path.startsWith(first + '/'))) items = items.map((i) => ({ ...i, path: i.path.slice(first.length + 1) }));
  const { chosen, skipped } = pick(items);
  const dec = new TextDecoder();
  return {
    name: file.name.replace(/\.zip$/i, ''),
    origin: 'zip',
    files: chosen.map((i) => ({ path: i.path, content: dec.decode(i.data) })).sort((a, b) => a.path.localeCompare(b.path)),
    skipped
  };
}

export function districtOf(path: string): string {
  const parts = path.split('/');
  if (parts.length === 1) return '(root)';
  if (['src', 'lib', 'packages', 'apps', 'app'].includes(parts[0]) && parts.length > 2) return `${parts[0]}/${parts[1]}`;
  return parts[0];
}
