'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');

function realPath(value) {
  try { return fs.realpathSync(value); } catch { return path.resolve(value); }
}
function plan({root, home = os.homedir(), env = process.env, mode = 'start', canonicalize = realPath}) {
  const port = env.PORT || '3012';
  if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
    throw new Error('PORT must be an integer between 1024 and 65535.');
  if (Number(port) === 3000)
    throw new Error('Port 3000 is reserved for the managed main demo. Use a preview port such as 3012.');
  const workspace = path.join(home, 'Developer/HomeTruth');
  const canonical = path.join(workspace, 'demo-main/frontend');
  const launcher = path.join(workspace, 'demo-main/backend/scripts/investor-demo/main-demo.cjs');
  const config = path.join(workspace, 'demo-main/runtime/config.json');
  if (canonicalize(root) === canonicalize(canonical))
    return {kind:'instructions', command:`node ${JSON.stringify(launcher)} frontend ${JSON.stringify(config)}`};
  const childEnv = {...env, HOST:env.HOST || '127.0.0.1', PORT:String(Number(port)), BROWSER:env.BROWSER || 'none'};
  if (mode === 'branch-preview') Object.assign(childEnv, {
    HOMETRUTH_PREVIEW_API_PROXY:'true', REACT_APP_API_BASE_URL:'', REACT_APP_HOMEPAGE_PREVIEW_DEFAULT:'true',
  });
  if (mode === 'all') return {kind:'all', command:'bash', args:[path.resolve(root, '../start-local.sh')], env:childEnv};
  return {kind:'cra', command:process.execPath, args:[path.join(root,'node_modules/react-scripts/scripts/start.js')], env:childEnv};
}
function run({root = path.resolve(__dirname,'..'), home, env, mode, spawn = cp.spawn, log = console.log} = {}) {
  const launch = plan({root,home,env,mode});
  if (launch.kind === 'instructions') {
    log('Start the permanent main frontend with its guarded launcher:');
    log(launch.command);
    return null;
  }
  const child = spawn(launch.command,launch.args,{cwd:root,env:launch.env,stdio:'inherit'});
  process.once('SIGINT',()=>child.kill('SIGINT'));
  process.once('SIGTERM',()=>child.kill('SIGTERM'));
  child.once('error',error=>{console.error(error.message);process.exitCode=1;});
  child.once('exit',(code,signal)=>{process.exitCode=code ?? (signal ? 1 : 0);});
  return child;
}
if (require.main === module) {
  try { run({mode:process.argv[2] || 'start'}); }
  catch(error) {console.error(error.message);process.exitCode=1;}
}
module.exports = {plan,run};
