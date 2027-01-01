import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {WebSocket} from 'ws';

const script=fileURLToPath(new URL('../src/index.js',import.meta.url));
async function setup(t){
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:script,compatibilityDate:'2026-07-01',durableObjects:{ROOMS:{className:'Room',useSQLite:true},LIMITS:{className:'Limiter',useSQLite:true}}}));
 t.after(()=>mf.dispose());
 const base=await mf.ready;
 return {http:base,url:`ws://${base.host}/ws`};
}
async function connect(s,device,room='a'.repeat(64)){const ws=new WebSocket(`${s.url}?room=${room}&device=${device}`);ws.on('error',()=>{});ws.inbox=[];ws.waiting=[];ws.on('message',data=>{const frame=JSON.parse(data);const next=ws.waiting.shift();next?next(frame):ws.inbox.push(frame);});ws.closed=new Promise(resolve=>ws.once('close',(code,reason)=>resolve([code,String(reason)])));await once(ws,'open');return ws;}
const next=ws=>ws.inbox.length?Promise.resolve(ws.inbox.shift()):new Promise(resolve=>ws.waiting.push(resolve));
const send=(ws,value)=>ws.send(JSON.stringify(value));
const offer={v:1,t:'pair_offer',device:'laptop',commit:Buffer.alloc(32).toString('base64')};
const sealed=(t,d,ctr=1)=>({v:1,t,d,ctr,c:Buffer.alloc(16).toString('base64')});

test('health check answers, and browsers and bad requests are turned away',async t=>{
 const s=await setup(t);
 assert.equal(await(await fetch(new URL('/healthz',s.http))).text(),'ok');
 const status=(query,headers)=>new Promise(resolve=>{const ws=new WebSocket(s.url+query,{headers});ws.on('error',()=>{});ws.on('unexpected-response',(_q,res)=>{res.resume();resolve(res.statusCode);ws.terminate();});ws.on('open',()=>resolve(101));});
 assert.equal(await status('?room=short&device=phone'),400);
 assert.equal(await status(`?room=${'a'.repeat(64)}&device=phone`,{origin:'https://example.com'}),403);
});

test('frames pass both ways, including a shared item and its receipt',async t=>{
 const s=await setup(t),laptop=await connect(s,'laptop'),phone=await connect(s,'phone');
 send(laptop,sealed('ping','l2p'));assert.deepEqual(await next(phone),sealed('ping','l2p'));
 send(phone,sealed('desk_item','p2l'));assert.equal((await next(laptop)).t,'desk_item');
 send(laptop,sealed('desk_ack','l2p'));assert.equal((await next(phone)).t,'desk_ack');
});

test('a late phone gets the waiting offer, and a third device cancels the pairing',async t=>{
 const s=await setup(t),laptop=await connect(s,'laptop');send(laptop,offer);
 await new Promise(r=>setTimeout(r,200));
 const phone=await connect(s,'phone');assert.deepEqual(await next(phone),offer);
 const third=await connect(s,'phone');
 assert.equal((await third.closed)[1],'role_collision');
 assert.equal((await next(laptop)).t,'pair_cancel');
});

test('bad frames close the socket',async t=>{
 const s=await setup(t);let n=0;
 for(const bad of ['{',JSON.stringify({v:1,t:'unknown'}),JSON.stringify({...sealed('ping','l2p'),text:'plain'}),JSON.stringify({v:1,t:'pair_join'}),Buffer.from('x')]){
  const ws=await connect(s,'laptop',String(++n).repeat(64));ws.send(bad);assert.equal((await ws.closed)[0],1008);
 }
 const big=await connect(s,'laptop','b'.repeat(64));big.send('x'.repeat(65537));assert.equal((await big.closed)[0],1009);
 const flood=await connect(s,'laptop','c'.repeat(64));for(let i=1;i<=51;i++)send(flood,sealed('ping','l2p',i));assert.equal((await flood.closed)[1],'rate_limited');
});

test('in a session a phone that comes back replaces its dead socket',async t=>{
 const s=await setup(t),laptop=await connect(s,'laptop'),phone=await connect(s,'phone');
 send(laptop,sealed('ping','l2p'));await next(phone);
 const back=await connect(s,'phone');
 assert.equal((await phone.closed)[1],'replaced');
 send(laptop,sealed('ping','l2p',2));assert.equal((await next(back)).ctr,2);
});

test('pairing codes cannot be tried in bulk',async t=>{
 const s=await setup(t);let refused=0;
 for(let i=0;i<22;i++)await new Promise(resolve=>{const ws=new WebSocket(`${s.url}?room=${i.toString(16).padStart(64,'0')}&device=phone`);ws.on('error',()=>{});ws.on('open',()=>{ws.close();resolve();});ws.on('unexpected-response',(_q,res)=>{if(res.statusCode===429)refused++;res.resume();ws.terminate();resolve();});});
 assert.equal(refused,2);
});

test('the real laptop and phone code pair through it and sync 100 events',async t=>{
 const {MockPeer}=await import('../../tools/mock-peer/index.mjs');
 const s=await setup(t),received=[];
 const laptop=new MockPeer({role:'laptop',relayUrl:s.url}),phone=new MockPeer({role:'phone',relayUrl:s.url,eventLedger:{upToSeq:0,settle:async body=>{received.push(...body.events);return {applied:body.events,upToSeq:body.events.at(-1).seq};}}});
 t.after(()=>{laptop.close();phone.close();});
 const first=laptop.pair({code:'234567'});await new Promise(r=>setTimeout(r,300));
 const [l,p]=await Promise.all([first,phone.pair({code:'234567'})]);
 assert.equal(l.sid,p.sid);assert.deepEqual(l.PK,p.PK);
 laptop.close();phone.close();await new Promise(r=>setTimeout(r,200));
 await Promise.all([laptop.connectSession(),phone.connectSession()]);
 for(let i=0;i<2;i++)laptop.sendFrame('events',{fromSeq:i*50+1,events:Array.from({length:50},(_,j)=>({schemaVersion:'1.1.0',device:'laptop',deviceId:'public-test',id:randomUUID(),seq:i*50+j+1,source:'vscode',type:'edit_burst',ts:1,synthetic:true,payload:{editsPerMin:1,saves:0,errors:0,warnings:0}}))});
 for(let i=0;i<200&&received.length<100;i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(received.length,100);
});

test('the frame rules match the shared schemas',async()=>{
 const schemas=new URL('../../contracts/sync/schemas/',import.meta.url);
 const source=fs.readFileSync(script,'utf8');
 const types=JSON.parse(fs.readFileSync(new URL('encrypted_frame.schema.json',schemas))).properties.t.enum;
 for(const type of types)assert.ok(source.includes(`'${type}'`),type);
});

test('the repository root deploys the same relay',()=>{
 const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
 const own=read('../wrangler.jsonc'),root=read('../../wrangler.jsonc');
 assert.equal(root.main,`relay-worker/${own.main}`);
 for(const key of ['compatibility_date','durable_objects','migrations'])assert.deepEqual(root[key],own[key]);
});
