import test from 'node:test';import assert from 'node:assert/strict';import * as fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {build} from 'esbuild';import {fileURLToPath} from 'node:url';
async function load(file){const output=await build({entryPoints:[fileURLToPath(new URL(file,import.meta.url))],bundle:true,format:'esm',platform:'node',write:false});return import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].text).toString('base64'));}
const {SessionLog,toRecord}=await load('../src/main/sessionLog.ts');
const ts=1767225600000,session={task:'coding',plannedMin:25,strict:true,startedTs:ts,taskSource:'declared'};
const folder=async t=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hunch-sessions-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir;};

test('a stopped session records real minutes, and only a full one counts as completed',()=>{
 assert.equal(toRecord(session,ts+59_000),null);
 assert.deepEqual(toRecord(session,ts+10*60_000),{task:'coding',startedTs:ts,endedTs:ts+10*60_000,plannedMin:25,focusedMin:10,completed:false});
 assert.deepEqual(toRecord(session,ts+90*60_000),{task:'coding',startedTs:ts,endedTs:ts+25*60_000,plannedMin:25,focusedMin:25,completed:true});
});

test('history survives a restart, notifies only on completion, and can be cleared',async t=>{
 const dir=await folder(t);let now=ts;const notified=[];
 const log=new SessionLog(dir,r=>notified.push(r),()=>now);await log.load();
 log.observe(session);log.observe(session);now+=25*60_000;log.observe(null);
 log.observe({...session,startedTs:now});now+=5*60_000;log.observe(null);
 assert.equal(notified.length,1);
 await log.setNotify(false);
 const again=new SessionLog(dir);await again.load();
 assert.equal(again.read().notify,false);
 assert.deepEqual(again.read().sessions.map(s=>s.completed),[false,true]);
 assert.equal(await again.clear(),true);
 const empty=new SessionLog(dir);await empty.load();assert.equal(empty.read().sessions.length,0);
});

test('an unreadable history file starts empty instead of failing',async t=>{
 const dir=await folder(t);await fs.writeFile(path.join(dir,'sessions.json'),'not json');
 const log=new SessionLog(dir);await log.load();assert.deepEqual(log.read(),{notify:true,sessions:[]});
});

test('saved display choices are validated',async()=>{
 const {parsePrefs}=await load('../src/panel/prefs.ts');
 assert.deepEqual(parsePrefs(null),{theme:'dark',goalMin:120,welcomed:false,seenSession:0});
 assert.deepEqual(parsePrefs('{"theme":"neon","goalMin":7,"welcomed":1}'),{theme:'dark',goalMin:120,welcomed:false,seenSession:0});
 assert.equal(parsePrefs('oops').theme,'dark');
 assert.equal(parsePrefs('{"theme":"dark","goalMin":60}').goalMin,60);
});

test('a finished session is reported with notifications off, marked as silent',async t=>{
 const dir=await folder(t);let now=ts;const calls=[];
 const log=new SessionLog(dir,(r,notify)=>calls.push([r.completed,notify]),()=>now);await log.load();
 await log.setNotify(false);
 log.observe(session);now+=25*60_000;log.observe(null);
 assert.deepEqual(calls,[[true,false]]);
});
