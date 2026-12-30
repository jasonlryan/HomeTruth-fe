'use strict';
const { execFileSync } = require('node:child_process');
const { modelErrors } = require('./grounding.cjs');
const diagram = require('../../src/pages/ontology/diagram.cjs');
const contracts = require('./contracts.json');
const concepts = diagram(require('../../src/pages/ontology/ontology.json'));
const atlas = diagram(require('../../src/pages/ontology/database.json'));

function coverage(graph, schema) {
  const errors = [];
  const tables = new Map(schema.nodes.map(n => [n.id, n]));
  const implemented = new Set(graph.nodes.filter(n => !n.planned).map(n => n.id));
  const mapped = new Set();
  if (implemented.size !== graph.nodes.filter(n => !n.planned).length) errors.push('duplicate implemented concept');
  for (const node of graph.nodes.filter(n => !n.planned)) {
    if (!graph.edges.some(e => !e.planned && e.source !== e.target && implemented.has(e.source)
        && implemented.has(e.target) && (e.source === node.id || e.target === node.id))) {
      errors.push(node.id + ' has no implemented relationship');
    }
    // Action type is a controlled vocabulary, never a standalone UI data source.
    if (!node.mapping.length && node.id !== 'intent') errors.push(node.id + ' has no storage');
    for (const entry of node.mapping) {
      const [table, column] = entry.split('.');
      const target = tables.get(table);
      if (!target || (column && !target.columns.some(c => c.name === column))) errors.push(node.id + ' invalid mapping ' + entry);
      mapped.add(table);
    }
  }
  for (const table of tables.keys()) {
    if (table !== 'SequelizeMeta' && !mapped.has(table)) errors.push(table + ' has no ontology owner');
  }
  return errors;
}

function changedUI(root, ref) {
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  const base = git('merge-base',ref,'HEAD');
  return [
    ...git('diff','--name-only','--diff-filter=ACMRT','-z',base).split('\0'),
    ...git('ls-files','--others','--exclude-standard','-z').split('\0'),
  ].filter(file => /^(src|public)\//.test(file) && /\.(?:[cm]?[jt]sx?|html)$/.test(file)
    && !/\.(test|spec)\./.test(file)
    && !['src/pages/ontology/diagram.cjs','src/pages/ontology/AdminOntology.jsx'].includes(file));
}

function localErrors(changed) {
  const covered = new Set(contracts.flatMap(rule => [...rule.files, rule.client]));
  return [
    ...coverage(concepts, atlas),
    ...contracts.flatMap(rule => modelErrors(concepts,atlas,rule).map(msg => rule.entity + ': ' + msg)),
    ...changed.filter(file => !covered.has(file)).map(file => file + ': changed UI needs a grounded contract'),
  ];
}

module.exports = { coverage, changedUI, localErrors, contracts };
if (require.main === module) {
  const errors = localErrors(changedUI(process.cwd(), process.argv[2] || 'origin/main'));
  for (const error of errors) console.error('BLOCK', error);
  if (errors.length) process.exitCode = 1;
  else console.log('All implemented entities are connected and all domain tables mapped.');
}
