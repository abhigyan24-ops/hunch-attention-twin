import test from 'node:test';import assert from 'node:assert/strict';import * as fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {build} from 'esbuild';import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),outfile=path.join(root,`out/test/log-wipe-${process.pid}.mjs`);
await build({stdin:{contents:"export * from './src/main/errorLog';export * from './src/main/wipe';",resolveDir:root},outfile,bundle:true,platform:'node',format:'esm'});
const {createErrorLog,scrub,requestWipe,wipeIfRequested}=await import(pathToFileURL(outfile));
const temp=t=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hunch-wipe-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;};

test('the log keeps warnings, hides keys and user names, and rotates',t=>{
 const log=createErrorLog(path.join(temp(t),'logs'));
 log.write('error','Failed for',new Error('boom'));
 assert.match(fs.readFileSync(log.file,'utf8'),/error Failed for Error: boom/);
 assert.equal(scrub('token=abcdefghijklmnopqrstuv at C:\\Users\\Asha\\x'),'token=[key] at C:\\Users\\[user]\\x');
 assert.equal(scrub('gsk_abcdefgh12345678'),'[key]');
 fs.writeFileSync(log.file,'x'.repeat(1_000_001));log.write('warn','next');
 assert.ok(fs.existsSync(`${log.file}.1`));assert.ok(fs.statSync(log.file).size<200);
});

test('data is deleted only when asked, and then all of it',t=>{
 const userData=temp(t),home=temp(t);
 fs.writeFileSync(path.join(userData,'events.jsonl'),'x');fs.mkdirSync(path.join(userData,'sync'));fs.mkdirSync(path.join(home,'.dhyan'));fs.mkdirSync(path.join(home,'Documents'));
 assert.equal(wipeIfRequested(userData,home),false);assert.ok(fs.existsSync(path.join(userData,'events.jsonl')));
 requestWipe(userData);assert.equal(wipeIfRequested(userData,home),true);
 assert.deepEqual(fs.readdirSync(userData),[]);assert.deepEqual(fs.readdirSync(home),['Documents']);
});

test('what could not be deleted is retried at the next start, and nothing made since',t=>{
 const userData=temp(t),home=temp(t),locked=path.join(userData,'events.jsonl'),other=path.join(userData,'settings.json');
 fs.writeFileSync(locked,'old');fs.writeFileSync(other,'old');requestWipe(userData);
 const told=[];
 wipeIfRequested(userData,home,names=>told.push(...names),target=>{if(target===locked)throw Error('EBUSY');fs.rmSync(target,{recursive:true,force:true});});
 assert.deepEqual(told,['events.jsonl']);assert.ok(fs.existsSync(locked));assert.equal(fs.existsSync(other),false);
 fs.writeFileSync(other,'new');
 assert.equal(wipeIfRequested(userData,home),true);
 assert.equal(fs.existsSync(locked),false);assert.equal(fs.readFileSync(other,'utf8'),'new');
 assert.equal(wipeIfRequested(userData,home),false);
});

test("the running app's own lock is left alone and is not reported",t=>{
 const userData=temp(t),home=temp(t),lock=path.join(userData,'lockfile'),marker=path.join(userData,'delete-all-data');
 fs.writeFileSync(lock,'');fs.writeFileSync(path.join(userData,'events.jsonl'),'old');
 // What a build without this rule left behind after failing on the lock.
 fs.writeFileSync(marker,JSON.stringify([lock]));
 const told=[],held=target=>{if(target===lock)throw Error('EBUSY');fs.rmSync(target,{recursive:true,force:true});};
 assert.equal(wipeIfRequested(userData,home,names=>told.push(...names),held),true);
 assert.deepEqual(told,[]);assert.equal(fs.existsSync(marker),false);
 requestWipe(userData);wipeIfRequested(userData,home,names=>told.push(...names),held);
 assert.deepEqual(told,[]);assert.equal(fs.existsSync(path.join(userData,'events.jsonl')),false);assert.ok(fs.existsSync(lock));
});
