const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect, newCopies } = require('../review/source.cjs');
const { endpoints, requests, mismatches } = require('../review/routes.cjs');
const { modelErrors, check, envelopeErrors } = require('../review/grounding.cjs');

const app = files => inspect(new Map(Object.entries(files)), ['tool','testing'], ['index.js','cli.cjs','a.test.js']);
test('advisories distinguish a shadowed member, orphan and unused dependency from real roots', () => {
  const files = {
    'index.js': "import './barrel'; import('./lazy'); class A { load(){} load(){} } const b={x:1, 'x':2};",
    'barrel.js': "export { main as action } from './feature';",
    'feature.js': 'export function main(){}', 'lazy.jsx': 'export default <div/>;',
    'cli.cjs': "require('./task')", 'task.js': '', 'a.test.js': "require('testing/helpers')",
    'loose.js': "import './loose';",
  };
  const findings = app(files).findings;
  assert.equal(findings.length,4);
  assert.match(findings.join(), /shadowed member load/);
  assert.match(findings.join(), /shadowed member x/);
  assert.match(findings.join(), /loose.js:1 unreachable/);
  assert.match(findings.join(), /unused direct package tool/);
  files['index.js'] = "import './barrel'; import('./lazy'); import './loose'; class A { get x(){} set x(v){} static load(){} load(){} }";
  files['task.js'] = "require('tool')";
  assert.deepEqual(app(files).findings, []);
});

test('a new duplicate cannot hide behind a removed duplicate or shifted lines', () => {
  const block = Array.from({ length: 9 }, (_,i) => 'let value' + i + ' = evaluate(' + i + ');').join('\n');
  const base = new Map([['a.js',block],['b.js',block]]);
  const after = new Map([['a.js','\n' + block],['b.js',block]]);
  assert.deepEqual(newCopies(after,base).added, []);
  after.set('c.js',block);
  assert.deepEqual(newCopies(after,base).added,[['a.js:2','c.js:1']]);
  after.delete('c.js');
  assert.deepEqual(newCopies(after,base).added, []);
});

test('mounted endpoint, HTTP verb, parameters and successful response fields must agree', () => {
  const files = {
    'server.js': "app.use('/api/home',require('./routes'));",
    'routes.js': "const ctrl=require('./handler'); router.get('/:home',ctrl.read);",
    'handler.js': 'class Controller { read(req,res){ res.status(200).json({data:{items:[]}}) } }',
    'src/api.js': 'export const get = id => api.get(`/api/home/${id}`);',
  };
  const {trees} = app(files);
  const routes = endpoints(trees);
  assert.deepEqual(mismatches(routes,requests(trees)), []);
  files['src/api.js'] = "api.post('/api/home/missing')";
  assert.match(mismatches(routes, requests(app(files).trees)).join(), /src\/api.js:1 missing endpoint POST/);
  assert.match(envelopeErrors(trees.get('handler.js'),'read',['data.notes']).join(), /missing response field data.notes/);
  assert.deepEqual(envelopeErrors(trees.get('handler.js'),'read',['data.items']), []);
});

test('new UI, proposed entities, disconnected relationships and absent fields block review', () => {
  const concepts = { nodes: [{ id:'task', mapping:['tasks'], planned:false }, { id:'home', mapping:['homes'], planned:false }],
    edges: [{source:'home', target:'task', planned:false}] };
  const atlas = { nodes:[{ id:'tasks', columns:[{name:'title'}] }], edges:[{source:'tasks',col:'home_id',target:'homes'}] };
  const contract = {entity:'task',parent:'home',table:'tasks',via:'home_id',columns:['title']};
  assert.deepEqual(modelErrors(concepts,atlas,contract), []);
  assert.match(modelErrors(concepts,atlas,{...contract,columns:['missing']}).join(), /missing column/);
  assert.match(modelErrors(concepts,atlas,{...contract,via:'owner_id'}).join(), /foreign key/);
  assert.match(modelErrors({...concepts,edges:[]},atlas,contract).join(), /relationship/);
  concepts.nodes[0].planned = true;
  assert.match(modelErrors(concepts,atlas,contract).join(), /unimplemented/);
  assert.match(check({contracts:[], changed:['src/new.jsx']}).join(), /grounded contract/);
});

test('extension manifest, popup assets, calculator aliases and saved viewer remain reachable', () => {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.resolve(__dirname,'../..');
  const folder = path.join(root,'public/zoopla-extension');
  const manifest = require(path.join(folder,'manifest.json'));
  const assets = [manifest.background.service_worker, manifest.action.default_popup,
    ...manifest.web_accessible_resources.flatMap(r => r.resources), ...manifest.content_scripts.flatMap(s => s.js)];
  for (const asset of assets) {
    assert.ok(fs.existsSync(path.join(folder,asset)),asset);
    if (asset.endsWith('.html')) {
      for (const [,link] of fs.readFileSync(path.join(folder,asset),'utf8').matchAll(/(?:src|href)="([^"]+)"/g)) {
        if (!link.includes(':')) assert.ok(fs.existsSync(path.join(folder,link)),link);
      }
    }
  }
  const app = fs.readFileSync(path.join(root,'src/App.js'),'utf8');
  for (const alias of ['/budget','/budget-chat','/budget-calculator']) assert.ok(app.includes('path="'+alias+'" element={<BudgetChat />}'));
  assert.ok(app.includes('path="/budget/view/:id" element={<BudgetChatViewer />}'));
});
