/**
 * The Hunch relay as a Cloudflare Worker. It speaks the same protocol as relay/server.js: it passes frames
 * between one laptop and one phone and cannot read them, because the two ends encrypt them.
 * This folder is deployed on its own, so it repeats the frame rules in contracts/sync/schemas.
 */
import {DurableObject} from 'cloudflare:workers';

const MAX_FRAME=65536,FRAMES_PER_SEC=50,RENDEZVOUS_MS=300000,JOINS_PER_MIN=20;

const b64=(length,pad)=>v=>typeof v==='string'&&new RegExp(`^[A-Za-z0-9+/]{${length}}${pad}$`).test(v);
const oneOf=(...values)=>v=>values.includes(v);
const counter=min=>v=>Number.isInteger(v)&&v>=min;
const PAIRING={
 pair_offer:{required:{device:oneOf('laptop'),commit:b64(43,'=')}},
 pair_join:{required:{device:oneOf('phone'),pk:b64(87,'='),n:b64(22,'==')}},
 pair_reveal:{required:{device:oneOf('laptop'),pk:b64(87,'='),n:b64(22,'==')}},
 pair_confirm:{required:{device:oneOf('laptop','phone'),mac:b64(43,'=')}},
 pair_cancel:{required:{reason:v=>typeof v==='string'&&v.length>=1&&v.length<=100},optional:{device:oneOf('laptop','phone')}},
};
const HELLO={required:{device:oneOf('laptop','phone'),sn:b64(22,'=='),proto:v=>Array.isArray(v)&&v.length>=1&&v.every(Number.isInteger)&&v.includes(1),lastSeqAcked:counter(0),mac:b64(43,'=')}};
const ENCRYPTED={required:{d:oneOf('l2p','p2l'),ctr:v=>counter(1)(v)&&v<=1e9,c:v=>typeof v==='string'&&v.length>=24&&v.length<=MAX_FRAME}};
const SESSION=new Set(['hello','ping','pong','events','ack','state','pet_event','held_list','command','cmd_ack','desk_item','desk_ack','error']);

export function valid(frame){
 if(!frame||typeof frame!=='object'||Array.isArray(frame)||frame.v!==1)return false;
 const rules=Object.hasOwn(PAIRING,frame.t)?PAIRING[frame.t]:frame.t==='hello'?HELLO:SESSION.has(frame.t)?ENCRYPTED:null;
 if(!rules)return false;
 const optional=rules.optional??{};
 if(!Object.entries(rules.required).every(([key,check])=>Object.hasOwn(frame,key)&&check(frame[key])))return false;
 return Object.keys(frame).every(key=>key==='v'||key==='t'||Object.hasOwn(rules.required,key)||(Object.hasOwn(optional,key)&&optional[key](frame[key])));
}

export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==='GET'&&url.pathname==='/healthz')return new Response('ok');
  if(url.pathname!=='/ws')return new Response('Not found',{status:404});
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Expected a WebSocket',{status:426});
  // A web page open in a browser sends Origin. Hunch's own apps never do.
  if(request.headers.get('Origin')!==null)return new Response('Forbidden',{status:403});
  const room=url.searchParams.get('room')??'',device=url.searchParams.get('device');
  if(!/^[a-f0-9]{64}$/i.test(room)||(device!=='laptop'&&device!=='phone'))return new Response('Bad request',{status:400});
  return env.ROOMS.get(env.ROOMS.idFromName(room.toLowerCase())).fetch(request);
 },
};

/** Counts how often one address tries to join a pairing, so codes cannot be guessed in bulk. */
export class Limiter extends DurableObject{
 recent=[];
 async allow(){
  const now=Date.now();this.recent=this.recent.filter(at=>now-at<60000);
  if(this.recent.length>=JOINS_PER_MIN)return false;
  this.recent.push(now);return true;
 }
}

/** One laptop and one phone. The sockets sleep between messages, so an idle pair costs nothing. */
export class Room extends DurableObject{
 arrivals=new WeakMap();

 async fetch(request){
  const device=new URL(request.url).searchParams.get('device');
  const state=await this.ctx.storage.get('state');
  if(device==='phone'&&state?.type!=='session'){
   const ip=request.headers.get('CF-Connecting-IP')??'unknown';
   if(!await this.env.LIMITS.get(this.env.LIMITS.idFromName(ip)).allow())return new Response('Too many requests',{status:429});
  }
  const [client,server]=Object.values(new WebSocketPair());
  const taken=this.open(device);
  this.ctx.acceptWebSocket(server,[device]);
  const reply=()=>new Response(null,{status:101,webSocket:client});
  if(taken.length){
   // A phone that lost its network leaves a dead socket behind, so in a session the newer one wins.
   if(state?.type==='session')for(const old of taken)old.close(1008,'replaced');
   else{
    server.close(1008,'role_collision');
    if(state?.type==='rendezvous'){for(const other of this.ctx.getWebSockets())if(other!==server)this.send(other,JSON.stringify({v:1,t:'pair_cancel',reason:'third_client'}));await this.destroy('third_client');}
    return reply();
   }
  }
  if(device==='phone'&&state?.type==='rendezvous'&&state.offer)server.send(state.offer);
  return reply();
 }

 open(device){return this.ctx.getWebSockets(device).filter(ws=>ws.readyState===WebSocket.OPEN);}
 send(ws,data){try{ws.send(data);}catch{}}
 async destroy(reason){await this.ctx.storage.deleteAll();await this.ctx.storage.deleteAlarm();for(const ws of this.ctx.getWebSockets())try{ws.close(1008,reason);}catch{}}

 async webSocketMessage(ws,data){
  if(ws.readyState!==WebSocket.OPEN)return;
  const reject=reason=>ws.close(1008,reason);
  const now=Date.now(),recent=(this.arrivals.get(ws)??[]).filter(at=>now-at<1000);recent.push(now);this.arrivals.set(ws,recent);
  if(recent.length>FRAMES_PER_SEC)return reject('rate_limited');
  if(typeof data!=='string')return reject('schema_invalid');
  if(new TextEncoder().encode(data).length>MAX_FRAME)return ws.close(1009,'too_large');
  let frame;try{frame=JSON.parse(data);}catch{return reject('schema_invalid');}
  if(!valid(frame))return reject('schema_invalid');
  const [device]=this.ctx.getTags(ws);
  if(frame.device&&frame.device!==device)return reject('wrong_role');
  let state=await this.ctx.storage.get('state'),changed=false;
  if(state?.expires&&now>=state.expires)return this.destroy('room_expired');
  if(!state){
   if(frame.t==='pair_offer'&&device==='laptop')state={type:'rendezvous',expires:now+RENDEZVOUS_MS};
   else if(SESSION.has(frame.t)||frame.t==='hello')state={type:'session'};
   else return reject('initial_frame');
   changed=true;
  }
  const session=SESSION.has(frame.t)||frame.t==='hello';
  if(state.type==='rendezvous'?!Object.hasOwn(PAIRING,frame.t):!session)return reject('room_type');
  if(frame.t==='pair_offer'){if(device!=='laptop'||state.offer)return reject('offer_immutable');state.offer=data;changed=true;}
  if(frame.t==='pair_join'){if(device!=='phone'||!state.offer||state.joined)return reject('join_order');state.joined=true;changed=true;}
  if(frame.t==='pair_reveal'){if(device!=='laptop'||!state.joined||state.revealed)return reject('reveal_order');state.revealed=true;changed=true;}
  if(frame.t==='pair_confirm'&&!state.revealed)return reject('confirm_order');
  if(changed){await this.ctx.storage.put('state',state);if(state.expires)await this.ctx.storage.setAlarm(state.expires);}
  for(const peer of this.open(device==='phone'?'laptop':'phone'))this.send(peer,data);
  if(frame.t==='pair_cancel')await this.destroy('pair_cancelled');
 }

 async webSocketClose(ws){
  try{ws.close(1000);}catch{}
  // Only a pairing offer waits in an empty room.
  if(this.ctx.getWebSockets().some(other=>other!==ws&&other.readyState===WebSocket.OPEN))return;
  if((await this.ctx.storage.get('state'))?.type!=='rendezvous')await this.ctx.storage.deleteAll();
 }

 async alarm(){await this.destroy('room_expired');}
}
