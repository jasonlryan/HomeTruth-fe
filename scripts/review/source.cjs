'use strict';
const { parse } = require('@babel/parser');
const { posix: path } = require('node:path');
const audit = require('../audit-source.cjs');

const location = (file, node) => file + ':' + node.loc.start.line;
const code = /\.[cm]?jsx?$/;
const key = item => item.computed && !item.key?.type.endsWith('Literal')
  ? undefined : item.key?.name ?? item.key?.value;

function walk(node, visit, owner) {
  if (!node?.type) return;
  if (node.type === 'VariableDeclarator' || node.type === 'FunctionDeclaration') owner = node.id?.name;
  if (['ObjectMethod','ClassMethod'].includes(node.type) ||
      (node.type === 'ObjectProperty' && /FunctionExpression$/.test(node.value.type))) owner = key(node);
  visit(node, owner);
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) child.forEach(item => walk(item, visit, owner));
    else if (child?.type) walk(child, visit, owner);
  }
}

function resolve(files, from, name) {
  const base = path.join(path.dirname(from), name);
  return ['', '.js', '.jsx', '.cjs', '.mjs', '/index.js', '/index.jsx'].map(s => base + s).find(f => files.has(f));
}

function inspect(files, packages, entries) {
  const imports = new Map(), used = new Set(), findings = [], trees = new Map();
  for (const [file, source] of files) {
    if (!code.test(file)) continue;
    const tree = parse(source, { sourceType: 'unambiguous', plugins: ['jsx'], sourceFilename: file });
    trees.set(file, tree);
    const links = [];
    imports.set(file, links);
    walk(tree, node => {
      const call = node.type === 'CallExpression' && (node.callee.name === 'require' ||
        node.callee.type === 'Import' || node.callee.object?.name === 'require' && node.callee.property?.name === 'resolve');
      const spec = call ? node.arguments[0]?.value : node.source?.value;
      if (typeof spec === 'string') {
        if (spec.startsWith('.')) links.push(resolve(files, file, spec));
        else used.add(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'));
      }
      if (!['ClassBody','ObjectExpression'].includes(node.type)) return;
      const seen = new Map();
      for (const item of node.body || node.properties) {
        const name = key(item);
        if (name == null) continue;
        const id = (item.static ? 'static:' : 'instance:') + name;
        const previous = seen.get(id) || [];
        const accessorPair = previous.length === 1 && ['get','set'].includes(item.kind)
          && ['get','set'].includes(previous[0].kind) && item.kind !== previous[0].kind;
        if (previous.length && !accessorPair) findings.push(location(file,item) + ' shadowed member ' + name +
          ' first at line ' + previous[0].loc.start.line);
        seen.set(id, [...previous, item]);
      }
    });
  }
  const reached = new Set();
  function follow(file) {
    if (!file || reached.has(file)) return;
    reached.add(file);
    for (const next of imports.get(file) || []) follow(next);
  }
  entries.forEach(follow);
  for (const file of imports.keys()) if (!reached.has(file)) findings.push(file + ':1 unreachable from declared roots');
  for (const pkg of packages) if (!used.has(pkg)) findings.push('package.json unused direct package ' + pkg);
  return { findings, trees };
}

// Compare block multiplicity, independent of line shifts or unrelated removals.
function newCopies(files, base) {
  const frequencies = new Map();
  function copies(sources, baseline) {
    return audit([...sources], (block, location) => {
      const n = frequencies.get(block) || 0;
      if (baseline) frequencies.set(block, n + 1);
      else if (n) frequencies.set(block, n - 1);
      else added.push(location);
    });
  }
  const added = [];
  copies(base, true);
  const result = copies(files, false);
  return { added, result };
}
module.exports = { inspect, newCopies, walk, resolve, code, location };
