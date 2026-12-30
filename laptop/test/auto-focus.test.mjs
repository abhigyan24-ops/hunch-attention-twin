import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';import {build} from 'esbuild';import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),outfile=path.join(root,`out/test/auto-focus-${process.pid}.mjs`);
await build({entryPoints:[path.join(root,'src/main/autoFocus.ts')],outfile,bundle:true,platform:'node',format:'esm'});
const {AutoFocus}=await import(pathToFileURL(outfile));
const MIN=60_000,on={enabled:true,inSession:false,working:true};
const run=(auto,from,to,input)=>{const starts=[];for(let t=from;t<=to;t+=MIN/4)if(auto.tick(t,input))starts.push(t/MIN);return starts;};

test('starts after ten steady minutes, once',()=>{
 assert.deepEqual(run(new AutoFocus(),0,30*MIN,on),[10]);
});
test('stays off unless turned on, and a long break starts the count again',()=>{
 const auto=new AutoFocus();
 assert.deepEqual(run(auto,0,30*MIN,{...on,enabled:false}),[]);
 assert.deepEqual(run(auto,30*MIN,38*MIN,on),[]);
 run(auto,38*MIN,42*MIN,{...on,working:false});
 assert.deepEqual(run(auto,43*MIN,54*MIN,on),[53]);
});
test('does not restart right after a session ends',()=>{
 const auto=new AutoFocus();auto.tick(0,{...on,inSession:true});
 assert.deepEqual(run(auto,MIN,60*MIN,on),[56]);
});
