// Codemod: wrap user-facing string literals in tr(). Run once; safe to re-run (already-wrapped strings are skipped).
// Usage: node scripts/i18n-wrap.mjs [--dry] file...
import fs from 'node:fs';
import path from 'node:path';
import ts from 'ts5';

const PROPS = new Set(['text', 'label', 'title', 'desc', 'blurb', 'cause']);
const CALL_ARGS = { toast: [0], say: [0], log: [1], obj: [1], die: [1] };
const RETURN_FNS = new Set(['mentorTip', 'relLabel', 'whyNot']);
const ARRAY_PROPS = new Set(['gains']);

const dry = process.argv.includes('--dry');
const files = process.argv.slice(2).filter((f) => !f.startsWith('--'));

const hasWords = (s) => /[A-Za-z]{2,}/.test(s);

function nameFor(expr, used) {
  let base = 'v';
  if (ts.isIdentifier(expr)) base = expr.text;
  else if (ts.isPropertyAccessExpression(expr)) base = expr.name.text;
  else if (ts.isCallExpression(expr)) {
    const c = expr.expression;
    base = ts.isIdentifier(c) ? c.text : ts.isPropertyAccessExpression(c) ? c.name.text : 'v';
  }
  base = base.replace(/[^A-Za-z0-9_]/g, '') || 'v';
  let n = base;
  let i = 2;
  while (used.has(n)) n = `${base}${i++}`;
  used.add(n);
  return n;
}

/** Returns replacement source text for a string/template node, or null to leave it. */
function wrap(node, sf) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    if (!hasWords(node.text)) return null;
    return `tr(${JSON.stringify(node.text)})`;
  }
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text;
    const used = new Set();
    const params = [];
    for (const span of node.templateSpans) {
      const n = nameFor(span.expression, used);
      params.push(`${n}: ${span.expression.getText(sf)}`);
      text += `{${n}}` + span.literal.text;
    }
    if (!hasWords(text.replace(/\{\w+\}/g, ''))) return null;
    return `tr(${JSON.stringify(text)}, { ${params.join(', ')} })`;
  }
  return null;
}

function isTrCall(node) {
  return node.parent && ts.isCallExpression(node.parent) && ts.isIdentifier(node.parent.expression) && node.parent.expression.text === 'tr';
}

function enclosingFnName(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isFunctionDeclaration(p) && p.name) return p.name.text;
    if ((ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && p.parent && ts.isVariableDeclaration(p.parent)) return p.parent.name.getText();
  }
  return '';
}

/** Strings inside a conditional/|| chain still count as the property's value. */
function valueTargets(expr) {
  if (!expr) return [];
  if (ts.isParenthesizedExpression(expr)) return valueTargets(expr.expression);
  if (ts.isConditionalExpression(expr)) return [...valueTargets(expr.whenTrue), ...valueTargets(expr.whenFalse)];
  if (ts.isBinaryExpression(expr) && (expr.operatorToken.kind === ts.SyntaxKind.BarBarToken || expr.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) return [...valueTargets(expr.left), ...valueTargets(expr.right)];
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr) || ts.isTemplateExpression(expr)) return [expr];
  if (ts.isArrowFunction(expr) && !ts.isBlock(expr.body)) return valueTargets(expr.body);
  return [];
}

let total = 0;
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const edits = [];
  const seen = new Set();
  const add = (node) => {
    if (!node || seen.has(node.pos) || isTrCall(node)) return;
    const rep = wrap(node, sf);
    if (rep) {
      seen.add(node.pos);
      edits.push({ start: node.getStart(sf), end: node.getEnd(), rep });
    }
  };
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
      const key = node.name.text;
      if (PROPS.has(key)) valueTargets(node.initializer).forEach(add);
      if (ARRAY_PROPS.has(key) && ts.isArrayLiteralExpression(node.initializer)) node.initializer.elements.forEach(add);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fn = node.expression.text;
      if (CALL_ARGS[fn]) for (const i of CALL_ARGS[fn]) valueTargets(node.arguments[i]).forEach(add);
      if (fn === 'h') node.arguments.slice(2).forEach((a) => valueTargets(a).forEach(add));
    }
    if (ts.isReturnStatement(node) && RETURN_FNS.has(enclosingFnName(node))) valueTargets(node.expression).forEach(add);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length) continue;
  edits.sort((a, b) => b.start - a.start);
  let out = src;
  for (const e of edits) out = out.slice(0, e.start) + e.rep + out.slice(e.end);
  if (!/import \{[^}]*\btr\b[^}]*\} from '[^']*i18n'/.test(out)) {
    const rel = path.relative(path.dirname(file), 'src/i18n').replace(/\\/g, '/');
    const spec = rel.startsWith('.') ? rel : `./${rel}`;
    out = `import { tr } from '${spec}';\n` + out;
  }
  total += edits.length;
  console.log(`${file}: ${edits.length}`);
  if (!dry) fs.writeFileSync(file, out);
}
console.log(`wrapped ${total} strings${dry ? ' (dry run)' : ''}`);
