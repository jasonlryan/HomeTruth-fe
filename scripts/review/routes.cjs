'use strict';
const { walk, resolve, location } = require('./source.cjs');
const verbs = new Set(['get','post','put','patch','delete']);
function url(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral') {
    let path = node.quasis[0].value.cooked;
    for (const [i, expr] of node.expressions.entries()) {
      if (expr.type === 'ConditionalExpression' && url(expr.consequent)?.startsWith('?') && url(expr.alternate) === '') break;
      path += ':param' + node.quasis[i+1].value.cooked;
    }
    return path;
  }
}
function signature(method, path) {
  return method.toUpperCase() + ' ' + path.split('?')[0].replace(/:\w+/g, ':id').replace(/\/+$/, '');
}

// Follow Express mounts, including required routers passed directly to use().
function endpoints(trees) {
  const routes = new Map();
  function router(file, prefix, parents = []) {
    if (!trees.has(file) || parents.includes(file)) return;
    const aliases = new Map();
    const moduleFor = node => node?.callee?.name === 'require' && node.arguments[0]?.value;
    walk(trees.get(file), node => {
      if (node.type === 'VariableDeclarator' && node.id.name && moduleFor(node.init)) aliases.set(node.id.name, moduleFor(node.init));
      if (node.type !== 'CallExpression' || !['router', 'app'].includes(node.callee.object?.name)) return;
      const method = node.callee.property?.name;
      const route = url(node.arguments[0]);
      if (!route?.startsWith('/')) return;
      if (verbs.has(method)) {
        const handler = node.arguments.at(-1);
        const spec = aliases.get(handler.object?.name);
        routes.set(signature(method, prefix + route), {
          at: location(file,node), handler: handler.property?.name,
          file: spec && resolve(trees,file,spec),
        });
      }
      if (method !== 'use') return;
      for (const arg of node.arguments.slice(1)) {
        const spec = aliases.get(arg.name) || moduleFor(arg);
        if (typeof spec === 'string' && spec.startsWith('.')) router(resolve(trees,file,spec), prefix + route.replace(/\/$/, ''), [...parents,file]);
      }
    });
  }
  router('server.js','');
  return routes;
}

function requests(trees) {
  const calls = [];
  // The dashboard chooses a concrete Express route using a literal chart/table name.
  const variants = new Map([['getAdminDashboardChart', new Set()], ['getAdminDashboardRecent', new Set()]]);
  for (const [file, tree] of trees) {
    if (file !== 'src/pages/AdminReportingDashboard.jsx') continue;
    walk(tree, node => {
      if (node.type === 'CallExpression' && node.arguments[0]?.type === 'StringLiteral') {
        variants.get(node.callee.name)?.add(node.arguments[0].value);
      }
    });
  }
  for (const [file, tree] of trees) {
    if (!file.startsWith('src/') || /\.(test|spec)\./.test(file)) continue;
    walk(tree, node => {
      if (node.type !== 'CallExpression' || !['api','axios'].includes(node.callee.object?.name)) return;
      const method = node.callee.property?.name;
      const path = url(node.arguments[0]);
      if (!verbs.has(method) || !path?.startsWith('/api/')) return;
      const helper = { '/api/admin/dashboard/charts/:param': 'getAdminDashboardChart',
        '/api/admin/dashboard/recent/:param': 'getAdminDashboardRecent' }[path];
      const names = variants.get(helper);
      const paths = names?.size ? [...names].map(name => path.replace(':param', name)) : [path];
      for (const value of paths) calls.push({ file, at: location(file,node), route: signature(method,value) });
    });
  }
  return calls;
}

function mismatches(routes, calls) {
  return calls.filter(call => !routes.has(call.route)).map(call => call.at + ' missing endpoint ' + call.route);
}
module.exports = { endpoints, requests, mismatches };
