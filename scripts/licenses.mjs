// Списък на лицензите на продукционните зависимости (директни и транзитивни).
// Чете package.json и node_modules, без допълнителни пакети. Записва src/content/licenses.json.
// Пускане: npm run licenses (след npm install).
import { existsSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src', 'content', 'licenses.json');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const rootPkg = readJson(join(root, 'package.json'));
const direct = new Set(Object.keys(rootPkg.dependencies ?? {}));

/** Намира папката на пакет по правилата на Node: от dir нагоре през node_modules. */
function locate(name, fromDir) {
  let dir = fromDir;
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function licenseOf(pkg) {
  const l = pkg.license ?? pkg.licenses;
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map((x) => (typeof x === 'string' ? x : x.type)).filter(Boolean).join(' OR ') || 'UNKNOWN';
  if (l && typeof l === 'object' && l.type) return l.type;
  return 'UNKNOWN';
}

function linkOf(pkg) {
  if (pkg.homepage) return /^https?:\/\//.test(pkg.homepage) ? pkg.homepage : `https://github.com/${pkg.homepage}`;
  const r = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  if (!r) return null;
  if (/^[\w.-]+\/[\w.-]+$/.test(r)) return `https://github.com/${r}`;
  return r.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '').replace(/^github:/, 'https://github.com/');
}

const seen = new Map(); // "name@version" -> запис
const queue = [...direct].map((name) => ({ name, from: root }));
while (queue.length) {
  const { name, from } = queue.pop();
  const dir = locate(name, from);
  if (!dir) continue; // незадължителна зависимост за друга платформа
  const pkg = readJson(join(dir, 'package.json'));
  const key = `${pkg.name}@${pkg.version}`;
  if (seen.has(key)) continue;
  seen.set(key, {
    name: pkg.name,
    version: pkg.version,
    license: licenseOf(pkg),
    homepage: linkOf(pkg),
    direct: direct.has(pkg.name),
  });
  for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) {
    queue.push({ name: dep, from: dir });
  }
}

const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
writeFileSync(out, JSON.stringify(list, null, 2) + '\n');
console.log(`Записани ${list.length} пакета (${list.filter((p) => p.direct).length} директни) в ${out}`);
