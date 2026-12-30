import test from 'node:test';import assert from 'node:assert/strict';import {once} from 'node:events';import {randomBytes,randomUUID} from 'node:crypto';import {WebSocket} from 'ws';import {createRelayServer,clientIp} from '../server.js';import {MockPeer} from '../../tools/mock-peer/index.mjs';
const room='a'.repeat(64),offer={v:1,t:'pair_offer',device:'laptop',commit:Buffer.alloc(32).toString('base64')};
const encrypted=(ctr=1)=>({v:1,t:'ping',d:'l2p',ctr,c:Buffer.alloc(16).toString('base64')});
async function setup(t,options={}){const relay=createRelayServer({port:0,logger:()=>{},...options});await relay.ready;t.after(()=>relay.close());return {...relay,url:`ws://127.0.0.1:${relay.address().port}/ws`};}
async function connect(s,role='laptop',id=room){const ws=new WebSocket(`${s.url}?room=${id}&device=${role}`);ws.on('error',()=>{});await once(ws,'open');return ws;}
const send=(ws,value)=>ws.send(JSON.stringify(value));
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('timeout');}
test('healthz and invalid endpoint/query',async t=>{const s=await setup(t);assert.equal(await(await fetch(s.url.replace('ws:','http:').replace('/ws','/healthz'))).text(),'ok');const code=await new Promise(resolve=>{const ws=new WebSocket(s.url+'?room=bad&device=phone');ws.on('error',()=>{});ws.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode);ws.terminate();});});assert.equal(code,400);});
test('opaque encrypted frames forward both ways without echo or payload logging',async t=>{const logs=[],s=await setup(t,{logger:e=>logs.push(e)}),a=await connect(s),b=await connect(s,'phone');let echo=false;a.on('message',()=>echo=true);const incoming=once(b,'message');send(a,encrypted());assert.deepEqual(JSON.parse((await incoming)[0]),encrypted());assert.equal(echo,false);const reverse=once(a,'message');send(b,{...encrypted(),d:'p2l'});await reverse;assert.deepEqual(Object.keys(logs[0]).sort(),['byteLength','device','room','type']);assert.equal(logs[0].room,'aaaaaaaa');});
test('duplicate role/third client rejected without replacing the existing socket',async t=>{const s=await setup(t),a=await connect(s);await connect(s,'phone');const duplicate=await connect(s);assert.equal((await once(duplicate,'close'))[0],1008);assert.equal(a.readyState,WebSocket.OPEN);assert.equal(s.stats.roleCollisions,1);});
test('immutable offer retained for late phone; pairing and session rooms cannot mix',async t=>{const s=await setup(t),a=await connect(s);send(a,offer);await until(()=>s.rooms.get(room)?.offer);const b=new WebSocket(s.url+`?room=${room}&device=phone`);const retained=once(b,'message');await once(b,'open');assert.deepEqual(JSON.parse((await retained)[0]),offer);const closed=once(a,'close');send(a,offer);assert.equal((await closed)[0],1008);const bClosed=once(b,'close');send(b,encrypted());assert.equal((await bClosed)[0],1008);});
test('binary, invalid JSON, unknown types, legacy frames and plaintext payloads fail closed',async t=>{for(const input of [Buffer.from('binary'),'{',{v:1,t:'unknown'},{type:'ping'},{...encrypted(),payload:{text:'CANARY_RELAY'}}]){const s=await setup(t),a=await connect(s),closed=once(a,'close');a.send(typeof input==='string'||Buffer.isBuffer(input)?input:JSON.stringify(input));assert.equal((await closed)[0],1008);}});
test('oversize frame closes1009 and sliding-window rate limit closes1008',async t=>{let s=await setup(t),a=await connect(s),closed=once(a,'close');a.send('x'.repeat(65537));assert.equal((await closed)[0],1009);s=await setup(t,{rateLimitPerSec:2});a=await connect(s);closed=once(a,'close');for(let i=1;i<=3;i++)send(a,encrypted(i));assert.equal((await closed)[0],1008);});
test('fixed rendezvous expiry and idle session expiry use fake clock; cached offer erased',async t=>{let now=1000;const s=await setup(t,{nowFn:()=>now,rendezvousTtlMs:100,idleTtlMs:200}),a=await connect(s);send(a,offer);await until(()=>s.rooms.get(room)?.offer);now=1099;s.expireIdleRooms();assert.equal(s.rooms.size,1);now=1100;const closed=once(a,'close');s.expireIdleRooms();assert.equal((await closed)[0],1008);assert.equal(s.rooms.size,0);const b=await connect(s);send(b,encrypted());await until(()=>s.rooms.get(room)?.type==='session');now=1299;s.expireIdleRooms();assert.equal(s.rooms.size,1);now=1300;s.expireIdleRooms();assert.equal(s.rooms.size,0);});
test('ten rendezvous joins per IP; forwarded IP trusted only from loopback proxy',async t=>{const s=await setup(t),a=await connect(s);send(a,offer);await until(()=>s.rooms.get(room)?.offer);for(let i=0;i<9;i++){const ws=await connect(s,'phone');const closed=once(ws,'close');ws.close();await closed;}const status=await new Promise(resolve=>{const ws=new WebSocket(s.url+`?room=${room}&device=phone`);ws.on('error',()=>{});ws.on('unexpected-response',(_,r)=>{r.resume();resolve(r.statusCode);ws.terminate();});});assert.equal(status,429);assert.equal(clientIp({socket:{remoteAddress:'203.0.113.7'},headers:{'x-forwarded-for':'1.2.3.4'}}),'203.0.113.7');assert.equal(clientIp({socket:{remoteAddress:'127.0.0.1'},headers:{'x-forwarded-for':'1.2.3.4'}}),'1.2.3.4');});
test('real relay pairs mock peers in both roles, establishes encrypted session and forwards100events',async t=>{const logs=[],s=await setup(t,{logger:e=>logs.push(e)});const received=[];const laptop=new MockPeer({role:'laptop',relayUrl:s.url}),phone=new MockPeer({role:'phone',relayUrl:s.url,eventLedger:{upToSeq:0,settle:async body=>{received.push(...body.events);return {applied:body.events,upToSeq:body.events.at(-1).seq};}}});t.after(()=>{laptop.close();phone.close();});const first=laptop.pair({code:'234567'});await until(()=>[...s.rooms.values()].some(r=>r.offer));const [l,p]=await Promise.all([first,phone.pair({code:'234567'})]);assert.equal(l.sid,p.sid);assert.deepEqual(l.PK,p.PK);laptop.close();phone.close();await Promise.all([laptop.connectSession(),phone.connectSession()]);for(let i=0;i<2;i++)laptop.sendFrame('events',{fromSeq:i*50+1,events:Array.from({length:50},(_,j)=>({schemaVersion:'1.1.0',device:'laptop',deviceId:'public-test',id:randomUUID(),seq:i*50+j+1,source:'vscode',type:'edit_burst',ts:1,synthetic:true,payload:{editsPerMin:1,saves:0,errors:0,warnings:0}}))});await until(()=>received.length===100);assert.doesNotMatch(JSON.stringify(logs),/CANARY|payload|pairingKey|commit|ciphertext/);});

test('third client in rendezvous cancels existing pairing without replacing a role',async t=>{const s=await setup(t),a=await connect(s);send(a,offer);await until(()=>s.rooms.get(room)?.offer);const b=new WebSocket(s.url+`?room=${room}&device=phone`);const retained=once(b,'message');await once(b,'open');await retained;const cancellation=once(a,'message'),third=await connect(s,'phone');assert.equal((await once(third,'close'))[0],1008);assert.equal(JSON.parse((await cancellation)[0]).t,'pair_cancel');assert.equal(s.rooms.size,0);});
test('a room nobody spoke in is dropped when the socket leaves',async t=>{const s=await setup(t),a=await connect(s);assert.equal(s.rooms.size,1);a.close();await until(()=>s.rooms.size===0);});

test('rooms and connections are capped', async t => {
 const relay = createRelayServer({ port: 0, host: '127.0.0.1', logger: () => {}, maxRooms: 1, maxConnectionsPerIp: 2 });
 await relay.ready;
 t.after(() => relay.close());
 const attempt = (room, device) => new Promise(resolve => {
  const ws = new WebSocket(`ws://127.0.0.1:${relay.address().port}/ws?room=${room.repeat(64)}&device=${device}`);
  ws.once('open', () => resolve('open'));
  ws.once('unexpected-response', (_request, response) => resolve(response.statusCode));
  ws.on('error', () => {});
 });
 assert.equal(await attempt('a', 'laptop'), 'open');
 assert.equal(await attempt('b', 'laptop'), 503);
 assert.equal(await attempt('a', 'phone'), 'open');
 assert.equal(await attempt('a', 'phone'), 429);
});
test('a socket that stops answering pings is dropped and its place can be taken again',async t=>{
  const relay=createRelayServer({port:0,logger:()=>{},heartbeatMs:50});await relay.ready;t.after(()=>relay.close());
  const url=`ws://127.0.0.1:${relay.address().port}/ws?room=${'c'.repeat(64)}&device=phone`;
  const hello=ws=>new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  const silent=new WebSocket(url,{autoPong:false}),closed=new Promise(resolve=>silent.once('close',resolve));await hello(silent);
  await closed;
  const back=new WebSocket(url);await hello(back);
  await new Promise(resolve=>setTimeout(resolve,200));
  assert.equal(back.readyState,WebSocket.OPEN);back.close();
});
test('session rooms left empty are freed, so strangers cannot use up the room cap',async t=>{
  const s=await setup(t,{maxRooms:2,maxConnectionsPerIp:1});
  const until2=async check=>{for(let i=0;i<200&&!check();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(check());};
  for(const id of ['1','2','3','4']){const ws=await connect(s,'laptop',id.repeat(64));ws.send(JSON.stringify(encrypted()));await until2(()=>s.rooms.get(id.repeat(64))?.type==='session');ws.close();await until2(()=>s.rooms.size===0);}
});

test('a hosted relay forwards a shared item and its acknowledgement and keeps both sockets',async t=>{
  const s=await setup(t),a=await connect(s),b=await connect(s,'phone');
  const frame=(type,d)=>({v:1,t:type,d,ctr:1,c:Buffer.alloc(16).toString('base64')});
  send(a,encrypted());await once(b,'message');
  const item=once(a,'message');send(b,frame('desk_item','p2l'));assert.equal(JSON.parse((await item)[0]).t,'desk_item');
  const ack=once(b,'message');send(a,frame('desk_ack','l2p'));assert.equal(JSON.parse((await ack)[0]).t,'desk_ack');
  assert.equal(a.readyState,WebSocket.OPEN);assert.equal(b.readyState,WebSocket.OPEN);
});
