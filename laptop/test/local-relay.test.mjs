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
 assert.deepEqual(c.lanAddresses({'vEthernet (WSL)':[entry('172.22.0.1')],Loopback:[entry('127.0.0.1',true)],'Wi-Fi':[entry('192.168.1.7')],Cellular:[entry('100.80.1.2')]}),['192.168.1.7']);
});

test('a VirtualBox adapter with an ordinary name is not offered to the phone',()=>{
 const entry=(address,mac='a4:5e:60:11:22:33')=>({family:'IPv4',address,mac,internal:false});
 const box=entry('192.168.56.1','0a:00:27:00:00:12'),wifi=entry('192.168.29.40'),wired=entry('10.0.0.5');
 assert.deepEqual(c.lanAddresses({'Ethernet 3':[box],Ethernet:[wired],'Wi-Fi':[wifi]}),['192.168.29.40','10.0.0.5']);
 assert.deepEqual(c.lanAddresses({'Ethernet 3':[entry('192.168.99.1','0A:00:27:00:00:01')],'Wi-Fi':[wifi]}),['192.168.29.40']);
 // With nothing else, it is still offered rather than nothing.
 assert.deepEqual(c.lanAddresses({'Ethernet 3':[box]}),['192.168.56.1']);
});

test('text shared on the phone reaches the laptop and is acknowledged only once stored',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'hunch-desk-'));t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const relay=await c.startLocalRelay({port:0,host:'127.0.0.1'});t.after(()=>relay.close());
 const url=`ws://127.0.0.1:${relay.port}/ws`,credentials=c.derivePairingKeyAndRoom(Buffer.alloc(32,3),Buffer.alloc(32,4));
 let working=false;const stored=[];
 const session=new c.SessionClient({relay:url,credentials,development:true,ledger:await c.EventLedger.open(directory,Date.now,()=>0),commands:await c.CommandLedger.open(directory),
  outbox:async()=>({events:[],droppedThrough:0}),stateBody:()=>null,onCommand:async()=>false,onBody:()=>{},
  onDeskItem:async item=>{if(!working)return false;stored.push(item);return true;}});
 const phone=new MockPeer({role:'phone',relayUrl:url});const acks=[];phone.onMessageCallback=(type,plain)=>{if(type==='desk_ack')acks.push(plain.b.id);};
 t.after(async()=>{phone.close();await session.stop();});
 session.start();await new Promise(r=>setTimeout(r,100));
 await phone.connectSession({sid:credentials.sid,PK:credentials.PK});await until(()=>session.snapshot().status==='connected'||phone.kP2L);
 await new Promise(r=>setTimeout(r,100));
 const item={id:'00000000-0000-4000-8000-000000000001',itemType:'url',content:'https://example.org/read-later',title:null,createdTs:1000};
 phone.sendFrame('desk_item',item);await new Promise(r=>setTimeout(r,100));assert.deepEqual(acks,[]);
 working=true;phone.sendFrame('desk_item',item);await until(()=>acks.length===1);assert.deepEqual(stored,[item]);assert.equal(acks[0],item.id);
});

test('discovery answers a new phone only while pairing is open, and proves itself to a paired one',async()=>{
 const PK=Buffer.alloc(32,7),sid='b'.repeat(64),n=Buffer.alloc(16,1).toString('base64');
 let open=false,own=null;const options={port:0,relayPort:47823,pairingOpen:()=>open,paired:()=>own};
 const ask=value=>c.answer(Buffer.from(JSON.stringify(value)),options);
 assert.equal(ask({hunch:1,find:'pair'}),null);
 open=true;assert.deepEqual(JSON.parse(ask({hunch:1,find:'pair'})),{hunch:1,here:47823});
 open=false;assert.equal(ask({hunch:1,find:c.findHash(sid,n),n}),null);
 own={sid,PK};assert.equal(ask({hunch:1,find:c.findHash('c'.repeat(64),n),n}),null);
 assert.deepEqual(JSON.parse(ask({hunch:1,find:c.findHash(sid,n),n})),{hunch:1,here:47823,proof:c.hereProof(PK,n,47823)});
 // The phone's test checks these same two values, so both sides stay in step.
 assert.equal(c.findHash(sid,n),'239f2b73a1e8c92061119be69203cf056b5478951c8d57188e7b3c45a27c0079');
 assert.equal(c.hereProof(PK,n,47823),'6fn1x4V2zitOnn64pfv/oowKo+cS7PUYt/pdmiAfcwk=');
});

test('discovery answers over the network',async t=>{
 const finder=await c.startDiscovery({port:0,relayPort:47823,host:'127.0.0.1',pairingOpen:()=>true,paired:()=>null,allowed:()=>true});t.after(()=>finder.close());
 const dgram=await import('node:dgram'),socket=dgram.createSocket('udp4');t.after(()=>socket.close());
 const got=once(socket,'message');socket.send(JSON.stringify({hunch:1,find:'pair'}),finder.port,'127.0.0.1');
 assert.deepEqual(JSON.parse((await got)[0]),{hunch:1,here:47823});
});

test('the built-in relay drops floods, oversize and binary frames, and caps rooms',async t=>{
 const relay=await c.startLocalRelay({port:0,host:'127.0.0.1'});t.after(()=>relay.close());
 const closed=async send=>{const ws=await open(relay.port,'laptop');const gone=once(ws,'close');send(ws);const [code]=await gone;await new Promise(r=>setTimeout(r,20));return code;};
 assert.equal(await closed(ws=>{for(let i=0;i<51;i++)ws.send('x');}),1008);
 assert.equal(await closed(ws=>ws.send('x'.repeat(65537))),1009);
 assert.equal(await closed(ws=>ws.send(Buffer.from('x'))),1008);
 const host=id=>new Promise(resolve=>{const ws=new WebSocket(`ws://127.0.0.1:${relay.port}/ws?room=${id.repeat(64)}&device=laptop`);ws.once('open',()=>resolve(101));ws.once('unexpected-response',(_q,res)=>resolve(res.statusCode));ws.once('error',()=>resolve('error'));});
 for(const id of ['1','2','3','4'])assert.equal(await host(id),101);
 assert.equal(await host('5'),404);
});
