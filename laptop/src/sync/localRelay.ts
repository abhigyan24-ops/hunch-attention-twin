import http from 'node:http';
import os from 'node:os';
import {WebSocket,WebSocketServer} from 'ws';

/**
 * The relay built into the desktop app, so a phone on the same Wi-Fi can pair without a hosted server.
 * It only forwards frames, which the two ends encrypt themselves.
 * Only this computer can open a room. Other devices can join a room that is already open, and nothing else.
 */
export const LOCAL_RELAY_PORT=47823;
const MAX_ROOMS=4,MAX_SOCKETS=12,MAX_TCP=64,MAX_FRAME=65536,FRAMES_PER_SEC=50;

export function isLoopbackAddress(ip:string){return ip==='::1'||/^(::ffff:)?127\./.test(ip);}
/** Private IPv4 ranges: the addresses a home or office network hands out. */
export function isPrivateAddress(ip:string){return /^(::ffff:)?(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);}

/** This computer's addresses on the local network, real adapters before virtual ones. */
export function lanAddresses(interfaces=os.networkInterfaces()){
 const virtual=/vethernet|virtual|vmware|vbox|wsl|hyper-v|docker|tailscale|zerotier|^tun|^tap/i;
 return Object.entries(interfaces).sort(([a],[b])=>Number(virtual.test(a))-Number(virtual.test(b)))
  .flatMap(([,list])=>(list??[]).filter(entry=>entry.family==='IPv4'&&!entry.internal&&isPrivateAddress(entry.address)).map(entry=>entry.address));
}

export interface LocalRelay{port:number;close():Promise<void>}

export function startLocalRelay(options:{port?:number;host?:string;heartbeatMs?:number;remoteAddress?:(req:http.IncomingMessage)=>string}={}):Promise<LocalRelay>{
 const rooms=new Map<string,{peers:Map<string,WebSocket>;offer:string|null}>();
 const server=http.createServer((_req,res)=>{res.writeHead(404);res.end();});
 const wss=new WebSocketServer({noServer:true,maxPayload:MAX_FRAME,perMessageDeflate:false});
 // Caps connections that never become a WebSocket, so another device cannot use up the app's handles.
 server.maxConnections=MAX_TCP;
 const alive=new WeakSet<WebSocket>();
 const refuse=(socket:import('node:stream').Duplex,status:string)=>socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
 server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>{});
  const ip=options.remoteAddress?.(req)??req.socket.remoteAddress??'';
  const own=isLoopbackAddress(ip);
  if(!own&&!isPrivateAddress(ip)){refuse(socket,'403 Forbidden');return;}
  // A web page open in any browser sends Origin. Hunch's own apps never do.
  if(req.headers.origin!==undefined){refuse(socket,'403 Forbidden');return;}
  let url:URL;try{url=new URL(req.url??'','http://relay.local');}catch{socket.destroy();return;}
  const id=(url.searchParams.get('room')??'').toLowerCase(),device=url.searchParams.get('device');
  if(url.pathname!=='/ws'||!/^[a-f0-9]{64}$/.test(id)||(device!=='laptop'&&device!=='phone')){refuse(socket,'400 Bad Request');return;}
  if(device==='laptop'&&!own){refuse(socket,'403 Forbidden');return;}
  let room=rooms.get(id);
  if(!room&&(!own||rooms.size>=MAX_ROOMS)){refuse(socket,'404 Not Found');return;}
  if(wss.clients.size>=MAX_SOCKETS||room?.peers.has(device)){refuse(socket,'409 Conflict');return;}
  wss.handleUpgrade(req,socket,head,ws=>{
   room??=rooms.get(id);
   if(!room){room={peers:new Map(),offer:null};rooms.set(id,room);}
   const current=room;
   if(current.peers.has(device)){ws.close(1008,'role_taken');return;}
   current.peers.set(device,ws);alive.add(ws);
   let windowStart=0,frames=0;
   ws.on('error',()=>{});
   ws.on('pong',()=>alive.add(ws));
   ws.on('message',(data,binary)=>{
    const now=Date.now();if(now-windowStart>=1000){windowStart=now;frames=0;}
    if(binary||++frames>FRAMES_PER_SEC){ws.close(1008,binary?'schema_invalid':'rate_limited');return;}
    const text=data.toString();
    if(device==='laptop'&&text.includes('"pair_offer"'))current.offer=text;
    const peer=current.peers.get(device==='phone'?'laptop':'phone');
    if(peer?.readyState===WebSocket.OPEN&&peer.bufferedAmount<MAX_FRAME*FRAMES_PER_SEC)peer.send(text);
   });
   ws.on('close',()=>{
    if(current.peers.get(device)!==ws)return;
    current.peers.delete(device);
    // The room belongs to this computer: without it the phone has nobody to talk to.
    if(device==='laptop'&&rooms.get(id)===current){rooms.delete(id);for(const peer of current.peers.values())peer.close(1001,'room_closed');}
   });
   if(device==='phone'&&current.offer)ws.send(current.offer);
  });
 });
 // A phone that leaves the Wi-Fi says nothing, so drop sockets that stop answering.
 const timer=setInterval(()=>{for(const ws of wss.clients){if(!alive.has(ws)){ws.terminate();continue;}alive.delete(ws);ws.ping();}},options.heartbeatMs??15000);
 timer.unref();
 return new Promise((resolve,reject)=>{
  server.once('error',error=>{clearInterval(timer);reject(error);});
  server.listen(options.port??LOCAL_RELAY_PORT,options.host??'0.0.0.0',()=>{
   let closing:Promise<void>|undefined;
   resolve({port:(server.address() as {port:number}).port,close:()=>closing??=new Promise<void>(done=>{clearInterval(timer);for(const ws of wss.clients)ws.terminate();rooms.clear();wss.close(()=>server.close(()=>done()));})});
  });
 });
}
