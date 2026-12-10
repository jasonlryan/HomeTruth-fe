const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {plan}=require('../start-local.cjs');
const home='/tmp/kan58-home';
const root='/tmp/kan58-preview';
const make=(options={})=>plan({root,home,env:{},canonicalize:path.resolve,...options});
test('every noncanonical checkout defaults to a non-main loopback preview',()=>{
 const launch=make();assert.equal(launch.kind,'cra');assert.equal(launch.env.PORT,'3012');assert.equal(launch.env.HOST,'127.0.0.1');assert.match(launch.args[0],/react-scripts\/scripts\/start.js$/);
 for(const branch of ['main','codex/kan58'])assert.equal(make({env:{GIT_BRANCH:branch}}).env.PORT,'3012');
});
test('port3000 is rejected for all modes and branch names, including canonical main',()=>{
 for(const mode of ['start','branch-preview','all'])for(const checkout of [root,path.join(home,'Developer/HomeTruth/demo-main/frontend')])for(const branch of ['main','feature'])assert.throws(()=>make({root:checkout,mode,env:{PORT:'3000',GIT_BRANCH:branch}}),/reserved/);
 for(const PORT of ['03000','3000abc','3e3','-1','65536'])assert.throws(()=>make({env:{PORT}}));
});
test('canonical main prints the exact guarded launcher instead of starting CRA',()=>{
 const p=make({root:path.join(home,'Developer/HomeTruth/demo-main/frontend')});assert.equal(p.kind,'instructions');assert.equal(p.command,`node "${home}/Developer/HomeTruth/demo-main/backend/scripts/investor-demo/main-demo.cjs" frontend "${home}/Developer/HomeTruth/demo-main/runtime/config.json"`);
});
test('branch-preview preserves its flags and permits an explicitly selected preview port',()=>{
 const p=make({mode:'branch-preview',env:{PORT:'3014',HOMETRUTH_LOCAL_CORE_API_PORT:'8377'}});assert.equal(p.env.PORT,'3014');assert.equal(p.env.HOMETRUTH_PREVIEW_API_PROXY,'true');assert.equal(p.env.REACT_APP_API_BASE_URL,'');assert.equal(p.env.HOMETRUTH_LOCAL_CORE_API_PORT,'8377');
});
test('dev:all preserves the sibling launcher with an explicit safe frontend port',()=>{
 const p=make({mode:'all'});assert.equal(p.kind,'all');assert.equal(p.command,'bash');assert.deepEqual(p.args,['/tmp/start-local.sh']);assert.equal(p.env.PORT,'3012');
});
test('actual npm entrypoints reject3000 before any child can start',()=>{
 for(const script of ['start','start:branch-preview','dev:all']){const r=spawnSync('npm',['run',script],{cwd:path.resolve(__dirname,'../..'),env:{...process.env,PORT:'3000'},encoding:'utf8'});assert.equal(r.status,1);assert.match(r.stderr,/Port 3000 is reserved/);}
});
test('real child launch receives preview3012 even on a branch called main',()=>{
 const fs=require('node:fs'),os=require('node:os');const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'kan58-start-'));
 try{const entry=path.join(fixture,'node_modules/react-scripts/scripts');fs.mkdirSync(entry,{recursive:true});fs.writeFileSync(path.join(entry,'start.js'),'console.log(JSON.stringify({port:process.env.PORT,host:process.env.HOST}));');
 const r=spawnSync(process.execPath,['-e',`require(${JSON.stringify(path.resolve(__dirname,'../start-local.cjs'))}).run({root:${JSON.stringify(fixture)},home:${JSON.stringify(home)},env:{GIT_BRANCH:'main'}})`],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),{port:'3012',host:'127.0.0.1'});
 }finally{fs.rmSync(fixture,{recursive:true,force:true});}
});
test('CLI rejects reserved port in actual main and feature git checkouts',()=>{
 const fs=require('node:fs'),os=require('node:os');const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'kan58-branches-'));
 try{fs.mkdirSync(path.join(fixture,'scripts'));fs.copyFileSync(path.resolve(__dirname,'../start-local.cjs'),path.join(fixture,'scripts/start-local.cjs'));fs.writeFileSync(path.join(fixture,'package.json'),JSON.stringify({scripts:{start:'node scripts/start-local.cjs'}}));
 for(const branch of ['main','codex/preview']){const git=spawnSync('git',['symbolic-ref','HEAD',`refs/heads/${branch}`],{cwd:fixture,encoding:'utf8'});if(git.status!==0){assert.equal(spawnSync('git',['init','--initial-branch',branch],{cwd:fixture,encoding:'utf8'}).status,0);}
 const r=spawnSync('npm',['start'],{cwd:fixture,env:{...process.env,PORT:'3000'},encoding:'utf8'});assert.equal(r.status,1);assert.match(r.stderr,/Port 3000 is reserved/);}
 }finally{fs.rmSync(fixture,{recursive:true,force:true});}
});
