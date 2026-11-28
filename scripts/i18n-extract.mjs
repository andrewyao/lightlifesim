// Collect every tr('…') source string into src/i18n/catalog.json and report gaps per locale.
// Usage: node scripts/i18n-extract.mjs [--check]   (--check exits 1 if any locale is missing keys)
import fs from 'node:fs';
import path from 'node:path';
import ts from 'ts5';

const ROOT = 'src';
const LOCALES = ['zh-Hant', 'zh-Hans'];
/** Which locale file a source file's strings belong to. */
const domainOf = (file) =>
  file.includes('/events/') ? 'events' : file.endsWith('lessons.ts') ? 'lessons' : file.includes('/ui/') || file.endsWith('game.ts') ? 'ui' : 'content';

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

const catalog = {};
const dynamic = [];
for (const file of walk(ROOT)) {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === 'tr' || n.expression.text === 'msg')) {
      const a = n.arguments[0];
      if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a))) {
        const d = domainOf(file);
        catalog[a.text] ??= d;
      } else dynamic.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

const keys = Object.keys(catalog).sort();
fs.writeFileSync('src/i18n/catalog.json', JSON.stringify(Object.fromEntries(keys.map((k) => [k, catalog[k]])), null, 1) + '\n');
console.log(`${keys.length} strings (${['ui', 'content', 'events', 'lessons'].map((d) => `${d}: ${keys.filter((k) => catalog[k] === d).length}`).join(', ')})`);
if (dynamic.length) console.log(`non-literal tr() calls (not translatable):\n  ${dynamic.join('\n  ')}`);

let missingTotal = 0;
for (const loc of LOCALES) {
  const have = {};
  for (const d of ['ui', 'content', 'events', 'lessons']) {
    const f = `src/i18n/locales/${loc}/${d}.json`;
    if (fs.existsSync(f)) Object.assign(have, JSON.parse(fs.readFileSync(f, 'utf8')));
  }
  const missing = keys.filter((k) => !have[k]);
  const stale = Object.keys(have).filter((k) => !(k in catalog));
  missingTotal += missing.length;
  console.log(`${loc}: ${keys.length - missing.length}/${keys.length} translated, ${stale.length} stale`);
}
if (process.argv.includes('--check') && missingTotal) process.exit(1);
