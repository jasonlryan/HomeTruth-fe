'use strict';
const { walk, location } = require('./source.cjs');
const { requests } = require('./routes.cjs');

function envelopeErrors(tree, handler, required) {
  const errors = [];
  let successes = 0;
  walk(tree, (node, owner) => {
    if (owner !== handler || node.type !== 'CallExpression' || node.callee.property?.name !== 'json') return;
    const receiver = node.callee.object;
    const status = receiver.callee?.property?.name === 'status' ? receiver.arguments[0]?.value : 200;
    if (!(status >= 200 && status < 300)) return;
    const body = node.arguments[0];
    for (const field of required) {
      let value = body;
      for (const part of field.split('.')) {
        value = value?.properties?.find(p => (p.key?.name || p.key?.value) === part)?.value;
      }
      if (!value) errors.push('line ' + node.loc.start.line + ' missing response field ' + field);
    }
    successes++;
  });
  if (!successes) errors.push('no verifiable JSON success for ' + handler);
  return errors;
}

function modelErrors(concepts, atlas, rule) {
  const errors = [];
  const entity = concepts.nodes.find(n => n.id === rule.entity);
  const parent = concepts.nodes.find(n => n.id === rule.parent);
  const table = atlas.nodes.find(n => n.id === rule.table);
  if (!entity || entity.planned !== false || !entity.mapping.includes(rule.table)) errors.push('unimplemented entity or wrong table');
  if (!parent || parent.planned !== false || !concepts.edges.some(e => !e.planned &&
    ((e.source === rule.entity && e.target === rule.parent) || (e.target === rule.entity && e.source === rule.parent)))) {
    errors.push('missing implemented relationship to ' + rule.parent);
  }
  if (!rule.columns?.length || !rule.via || !table) errors.push('missing table, columns or join');
  for (const name of rule.columns || []) {
    if (!table?.columns.some(c => c.name === name)) errors.push('missing column ' + name);
  }
  if (!atlas.edges.some(e => e.source === rule.table && e.col === rule.via && parent?.mapping.includes(e.target))) {
    errors.push('missing foreign key ' + rule.via + ' to ' + rule.parent);
  }
  return errors;
}

function check({ concepts, atlas, contracts, ui, api, routes, changed }) {
  const errors = [];
  const covered = new Set();
  for (const rule of contracts) {
    const fail = message => errors.push(rule.entity + '/' + rule.table + ': ' + message);
    modelErrors(concepts,atlas,rule).forEach(fail);
    if (!rule.scope?.trim() || !rule.files?.length || !rule.endpoints?.length) fail('scope, UI and service evidence required');
    for (const file of rule.files || []) {
      if (!ui.files.has(file)) fail('missing UI ' + file);
      covered.add(file);
    }
    if (!ui.files.has(rule.test) || !/\.(test|spec)\./.test(rule.test)) fail('missing regression ' + rule.test);
    for (const [helper, route, response] of rule.endpoints || []) {
      const endpoint = routes.get(route);
      if (!endpoint?.handler || !endpoint.file) { fail('missing endpoint or controller ' + route); continue; }
      if (!response?.length) { fail('no response fields for ' + route); continue; }
      const controller = api.trees.get(endpoint.file);
      for (const message of envelopeErrors(controller,endpoint.handler,response)) fail(endpoint.file + ' ' + message);
      const tree = ui.trees.get(rule.client);
      let matched = false;
      walk(tree, node => {
        if (node.type !== 'VariableDeclarator' || node.id.name !== helper) return;
        const calls = requests(new Map([[rule.client, node.init]]));
        if (!calls.some(call => call.route === route)) { fail(location(rule.client,node) + ' expected ' + route); return; }
        matched = true;
      });
      if (!matched) fail('missing client binding ' + helper + ' for ' + route);
      covered.add(rule.client);
    }
  }
  for (const file of changed) {
    if (!covered.has(file)) errors.push(file + ': changed UI needs a grounded contract');
  }
  return errors;
}
module.exports = { check, modelErrors, envelopeErrors };
