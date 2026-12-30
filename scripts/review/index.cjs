'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { inspect, newCopies, code } = require('./source.cjs');
const { endpoints, requests, mismatches } = require('./routes.cjs');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

function snapshot(root, ref) {
  const listing = git(root, 'ls-tree','-rz',ref).split('\0').filter(name => code.test(name));
  const blobs = execFileSync('git',['cat-file','--batch'], { cwd: root, maxBuffer: 64 * 1024 * 1024,
    input: listing.map(line => line.split('\t')[0].split(' ')[2] + '\n').join('') });
  let offset = 0;
  return new Map(listing.map(line => {
    const end = blobs.indexOf(10,offset);
    const size = Number(blobs.toString('utf8',offset,end).split(' ')[2]);
    offset = end + size + 2;
    return [line.slice(line.indexOf('\t')+1), blobs.toString('utf8', end+1, end+1+size)];
  }));
}

function scan(root, side, base) {
  const files = new Map();
  const names = git(root,'ls-files','-z','--cached','--others','--exclude-standard').split('\0');
  for (const file of names.filter(f => code.test(f))) {
    const full = path.join(root,file);
    if (fs.existsSync(full)) files.set(file, fs.readFileSync(full,'utf8'));
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(root,'package.json')));
  const packages = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const entries = [...files.keys()].filter(file =>
    /^(scripts|tests|migrations|seeders|public\/zoopla-extension)\/|\.(test|spec)\.|\.config\./.test(file));
  entries.push(...(side === 'frontend'
    ? ['src/index.js','src/popup.jsx','src/setupProxy.js','src/setupTests.js','src/dev/VisualReviewHarness.jsx',
       'src/dev/homepageReference.jsx', 'docs/user-flows/prototypes/home-record-setup/prototype.js',
       'docs/user-flows/prototypes/home-record-setup/journey.js', 'docs/user-flows/prototypes/home-record-setup/flow-samples.js']
    : ['server.js','agent-runtime/index.js','config/sequelize-cli.js','services/propertyRelationshipLifecycle.js']));
  // CLI binaries, build plugins and required peers can be used without an import.
  const external = side === 'frontend' ? ['tailwindcss','@testing-library/dom'] : ['sequelize-cli','nodemon'];
  const { trees, findings } = inspect(files, packages.filter(name => !external.includes(name)), entries);
  const before = snapshot(root,git(root,'merge-base',base,'HEAD').trim());
  const { result, added } = newCopies(files, before);
  console.log(side, 'repeated windows',result.duplicates.length,'candidate exports',result.orphanCandidates.length);
  for (const pair of added) findings.push('new duplicate ' + pair.join(' and '));
  for (const item of findings) console.log('advisory', side, item);
  return { files, trees, before };
}

const frontend = path.resolve(__dirname,'../..');
const backend = path.resolve(process.argv[2] || path.join(frontend,'../backend'));
const base = process.argv[3] || 'origin/main';
const ui = scan(frontend,'frontend',base);
const api = scan(backend,'backend',process.argv[4] || 'origin/main');
const routes = endpoints(api.trees);
const calls = requests(ui.trees);
console.log('Static Express endpoints', routes.size, 'client calls', calls.length);
for (const message of mismatches(routes, calls)) console.log('advisory', message);

const diagram = require('../../src/pages/ontology/diagram.cjs');
const concepts = diagram(require('../../src/pages/ontology/ontology.json'));
const atlas = diagram(require('../../src/pages/ontology/database.json'));
const branchBase = git(frontend,'merge-base',base,'HEAD').trim();
const changed = [
  ...git(frontend,'diff','--name-only','--diff-filter=ACMRT','-z',branchBase).split('\0'),
  ...git(frontend,'ls-files','--others','--exclude-standard','-z').split('\0'),
].filter(file => /^(src|public)\//.test(file) && code.test(file) && !/\.(test|spec)\./.test(file)
  && !['src/pages/ontology/diagram.cjs','src/pages/ontology/AdminOntology.jsx'].includes(file));
const contracts = require('./contracts.json');
const errors = require('./grounding.cjs').check({ concepts, atlas, contracts, ui, api, routes, changed });
// A new API call in an already mapped shared client also needs its own binding.
const priorCalls = requests(inspect(ui.before, [], []).trees);
const bindings = new Set(contracts.flatMap(rule => rule.endpoints.map(([, route]) => rule.client + ' ' + route)));
for (const call of calls) {
  if (bindings.has(call.file + ' ' + call.route)) continue;
  if (!priorCalls.some(old => old.file === call.file && old.route === call.route)) {
    errors.push(call.at + ' undeclared client route ' + call.route);
  }
}
for (const message of errors) console.error('BLOCK', message);
if (errors.length) process.exitCode = 1;
else console.log('Grounding checks passed for declared contracts and changed UI.');
