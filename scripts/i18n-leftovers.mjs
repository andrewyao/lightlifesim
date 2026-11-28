// List English-looking string literals that are not wrapped in tr(). Usage: node scripts/i18n-leftovers.mjs file...
import fs from 'node:fs';
import ts from 'ts5';
const files = process.argv.slice(2);
for (const f of files) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), 99, true);
  const visit = (n) => {
    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n)) && /[A-Za-z]{3,}[^]*\s[^]*[A-Za-z]{2,}|^[A-Z][a-z]{2,}/.test(n.text)) {
      let p = n.parent; let inTr = false;
      for (let q = n; q.parent; q = q.parent) if (ts.isCallExpression(q.parent) && q.parent.expression.getText(sf) === 'tr' && q.parent.arguments[0] === q) { inTr = true; break; }
      const isImport = ts.isImportDeclaration(p) || ts.isExportDeclaration(p);
      const isKey = ts.isPropertyAssignment(p) && p.name === n;
      const isClassAttr = ts.isPropertyAssignment(p) && ['class', 'style', 'className'].includes(p.name.getText(sf));
      if (!inTr && !isImport && !isKey && !isClassAttr && !/^[a-z-]+( [a-z-]+)*$/.test(n.text) && !n.text.includes('${')) console.log(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${n.text.slice(0, 70)}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
