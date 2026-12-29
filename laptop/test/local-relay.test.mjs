import test from 'node:test';import assert from 'node:assert/strict';import * as fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import {once} from 'node:events';import {WebSocket} from 'ws';import {syncModules} from './helpers/sync-modules.mjs';import {MockPeer} from '../../tools/mock-peer/index.mjs';
const c=await syncModules();
const room='a'.repeat(64);
async function until(fn){for(let i=0;i<400;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('condition_timeout');}
function open(port,device,headers){return new Promise(resolve=>{const ws=new WebSocket(`ws://127.0.0.1:${port}/ws?room=${room}&device=${device}`,{headers});ws.once('open',()=>resolve(ws));ws.once('unexpected-response',(_q,res)=>resolve(res.statusCode));ws.once('error',()=>resolve('error'));});}

test('the built-in relay lets another device join only a room this computer opened',async t=>{
 let from='192.168.1.20';const relay=await c.startLocalRelay({port:0,host:'127.0.0.1',remoteAddress:()=>from});t.after(()=>relay.close());
 assert.equal(await open(relay.port,'phone'),404);
 assert.equal(await open(relay.port,'laptop'),403);
 from='8.8.8.8';assert.equal(await open(relay.port,'phone'),403);
 from='127.0.0.1';assert.equal(await open(relay.port,'laptop',{origin:'https://example.invalid'}),403);
 const laptop=await open(relay.port,'laptop');
 from='192.168.1.20';const phone=await open(relay.port,'phone');
 assert.equal(await open(relay.port,'phone'),409);
 const got=once(laptop,'message');phone.send('hello');assert.equal((await got)[0].toString(),'hello');
 const closed=once(phone,'close');laptop.close();await closed;
 assert.equal(await open(relay.port,'phone'),404);
});

test('a phone pairs through the built-in relay with no relay server',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'hunch-relay-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const relay=await c.startLocalRelay({port:0,host:'127.0.0.1'});t.after(()=>relay.close());
 const store=new c.CredentialStore(directory,{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()});
 let paired=null;const pairing=new c.PairingController(store,async value=>{paired=value;},()=>{},{development:false});t.after(()=>pairing.stop());
 const url=`ws://127.0.0.1:${relay.port}/ws`;await pairing.begin(url,true);
 const phone=new MockPeer({role:'phone',relayUrl:url});t.after(()=>phone.close());
 const joined=phone.pair({code:pairing.snapshot().code,timeoutMs:3000});
 await until(()=>pairing.snapshot().confirmationNeeded);pairing.confirm(true,pairing.snapshot().confirmationId);
 const result=await joined;await until(()=>paired!==null);assert.deepEqual(paired.PK,result.PK);
});

test('only private network addresses are offered to the phone, real adapters first',()=>{
 const entry=(address,internal=false)=>({family:'IPv4',address,internal});
 assert.deepEqual(c.lanAddresses({'vEthernet (WSL)':[entry('172.22.0.1')],Loopback:[entry('127.0.0.1',true)],'Wi-Fi':[entry('192.168.1.7')],Cellular:[entry('100.80.1.2')]}),['192.168.1.7','172.22.0.1']);
});
