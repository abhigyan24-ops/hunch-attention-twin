import http from 'node:http';import {WebSocket,WebSocketServer} from 'ws';import {createHash,randomInt,timingSafeEqual} from 'node:crypto';
import {validateIngest} from './validate';import {EXT_MAX_PAYLOAD,ExtLedger} from './extLink';import type {ClientKind,FeedMessage} from './types';
export interface IngestOptions {port:number;token:string;allowedExtensionIds:string[];now?:()=>number;authTimeoutMs?:number;onMessage:(client:ClientKind,message:FeedMessage)=>void;onConnection?:(client:ClientKind,connected:boolean)=>void;/** Asks the person whether this browser extension may connect. True also remembers it. */onPairRequest?:(extensionId:string,code:string)=>Promise<boolean>}
export class IngestServer {
 private http=http.createServer((req,res)=>{res.writeHead(404);res.end();});private wss=new WebSocketServer({noServer:true,maxPayload:4096});
 private extWss=new WebSocketServer({noServer:true,maxPayload:EXT_MAX_PAYLOAD});private ext=new Set<WebSocket>();private ledger=new ExtLedger();private extState:string|null=null;private extDigest:string|null=null;private extVersion=0;
 private ids:Set<string>;private clients=new Map<ClientKind,WebSocket>();private origins=new Map<WebSocket,string|undefined>();
 private pairing=false;private refusals=0;
 private failures:number[]=[];private blockedUntil=0;private counters:Record<string,number>={};private closed=false;
 private constructor(private options:IngestOptions){this.ids=new Set(options.allowedExtensionIds);}
 static async start(options:IngestOptions){const server=new IngestServer(options);await server.listen();return server;}
 get port(){const address=this.http.address();return typeof address==='object'&&address?address.port:0;}
 get diagnostics(){return {...this.counters};}
 private now(){return (this.options.now??Date.now)();}
 private count(reason:string){this.counters[reason]=(this.counters[reason]??0)+1;}
 private failAuth(){const now=this.now();this.failures=this.failures.filter(ts=>now-ts<60000);this.failures.push(now);this.count('auth_failed');this.count('ingest.invalid');if(this.failures.length>=5){this.blockedUntil=now+300000;this.failures=[];}}
 setAllowedExtensionIds(ids:string[]){if(!ids.every(id=>/^[a-p]{32}$/.test(id)))throw Error('invalid_extension_id');this.ids=new Set(ids);for(const [ws,origin] of this.origins)if(origin&&!this.allowed(origin))ws.close(1008,'allowlist_changed');}
 private allowed(origin:string){return [...this.ids].some(id=>origin==='chrome-extension://'+id);}
 private validToken(value:string){return timingSafeEqual(createHash('sha256').update(value).digest(),createHash('sha256').update(this.options.token).digest());}
 private async listen(){
  this.http.on('upgrade',(req,socket,head)=>{socket.on('error',()=>this.count('frame_error'));// a client that resets mid-refusal must not crash the app
   if(req.url==='/ext'){this.upgradeExt(req,socket,head);return;}if(req.url==='/pair'){this.upgradePair(req,socket,head);return;}const origin=req.headers.origin;if(origin!==undefined&&!this.allowed(origin)){this.count('origin_rejected');socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}if(req.url!=='/ingest'){socket.end('HTTP/1.1 404 Not Found\r\n\r\n');return;}if(this.now()<this.blockedUntil){this.count('blocked');socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
   this.wss.handleUpgrade(req,socket,head,ws=>this.connect(ws,origin));});
  await new Promise<void>((resolve,reject)=>{this.http.once('error',()=>reject(Error('ingest_bind_failed')));this.http.listen(this.options.port,'127.0.0.1',resolve);});
 }
 private connect(ws:WebSocket,origin:string|undefined){this.origins.set(ws,origin);let client:ClientKind|null=null;const times:number[]=[];let rateNotice=-Infinity;
  const timer=setTimeout(()=>{if(!client){this.failAuth();ws.close(1008,'auth_timeout');}},this.options.authTimeoutMs??3000);timer.unref();
  const error=(code:'schema_invalid'|'rate_limited',reason:string)=>{this.count('ingest.invalid');this.count(reason);if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({kind:'error',code}));};
  ws.on('error',(error:Error&{code?:string})=>{this.count('ingest.invalid');this.count(error.code==='WS_ERR_UNSUPPORTED_MESSAGE_LENGTH'?'too_large':'frame_error');});
  ws.on('message',(data,binary)=>{
   if(ws.readyState!==WebSocket.OPEN)return;
   const now=this.now();while(times.length&&now-times[0]>=1000)times.shift();if(times.length>=20){this.count('rate_limited');this.count('ingest.invalid');if(now-rateNotice>=1000){rateNotice=now;if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({kind:'error',code:'rate_limited'}));}return;}times.push(now);
   let value:unknown;try{if(binary)throw Error();value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data as Buffer));}catch{if(!client){this.failAuth();ws.close(1008,'auth_invalid');}else error('schema_invalid','json_invalid');return;}
   if(!validateIngest(value)){if(!client){this.failAuth();ws.close(1008,'auth_invalid');}else error('schema_invalid','schema_invalid');return;}
   if(!client){if(this.now()<this.blockedUntil){ws.close(1008,'auth_blocked');return;}
    if(value.kind!=='auth'||!this.validToken(value.token)){this.failAuth();ws.close(1008,'auth_invalid');return;}
    clearTimeout(timer);client=value.client;const old=this.clients.get(client);this.clients.set(client,ws);old?.close(4002,'replaced');this.count('auth_success');try{this.options.onConnection?.(client,true);}catch{this.count('handler_failed');}ws.send(JSON.stringify({kind:'auth_ok',serverVersion:'1',config:{heartbeatSec:5}}));return;
   }
   if(this.clients.get(client)!==ws)return;
   const allowed=client==='vscode'?['ext_heartbeat','edit_burst','resume_first_edit','vscode_state']:['ext_heartbeat','tab_category'];
   if(value.kind==='auth'||!allowed.includes(value.kind)){error('schema_invalid','client_kind');return;}
   try{this.options.onMessage(client,value);}catch{error('schema_invalid','handler_failed');}
  });
  ws.on('close',()=>{clearTimeout(timer);this.origins.delete(ws);if(client&&this.clients.get(client)===ws){this.clients.delete(client);try{this.options.onConnection?.(client,false);}catch{this.count('handler_failed');}}});
 }
 /**
  * A new browser extension asks to connect. The person compares the code in the extension with the one
  * on this computer and allows it once. Nothing is handed out without that click.
  */
 private upgradePair(req:http.IncomingMessage,socket:import('node:stream').Duplex,head:Buffer){
  const id=/^chrome-extension:\/\/([a-p]{32})$/.exec(req.headers.origin??'')?.[1],ask=this.options.onPairRequest;
  // One question at a time, and no more after three refusals, so nothing can nag its way in.
  if(!id||!ask||this.pairing||this.refusals>=3){this.count('pair_rejected');socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
  // Set inside the callback: a malformed request is turned away without ever reaching it.
  this.wss.handleUpgrade(req,socket,head,ws=>{
   this.pairing=true;
   const code=String(randomInt(10000)).padStart(4,'0');
   const send=(message:object)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(message));};
   ws.on('error',()=>this.count('frame_error'));
   send({kind:'pair_code',code});
   ask(id,code).catch(()=>false).then(yes=>{
    this.pairing=false;
    if(yes){this.ids.add(id);send({kind:'paired',token:this.options.token});}else{this.refusals++;send({kind:'denied'});}
    ws.close(1000);
   });
  });
 }
 /** The VS Code extension's channel: a bearer token on the upgrade, then hello, batched events and acknowledgements. */
 private upgradeExt(req:http.IncomingMessage,socket:import('node:stream').Duplex,head:Buffer){
  const refuse=(status:string)=>socket.end(`HTTP/1.1 ${status}\r\n\r\n`);
  // VS Code connects from Node and sends no Origin. Anything with one is a web page.
  if(req.headers.origin!==undefined){this.count('origin_rejected');refuse('403 Forbidden');return;}
  if(this.now()<this.blockedUntil){this.count('blocked');refuse('403 Forbidden');return;}
  if(!this.validToken((req.headers.authorization??'').replace(/^Bearer /,''))){this.failAuth();refuse('401 Unauthorized');return;}
  this.extWss.handleUpgrade(req,socket,head,ws=>this.connectExt(ws));
 }
 private connectExt(ws:WebSocket){
  let windowId:string|null=null;const times:number[]=[];
  const send=(message:object)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(message));};
  const feed=(message:FeedMessage)=>{if(!validateIngest(message)){this.count('ingest.invalid');return;}try{this.options.onMessage('vscode',message);}catch{this.count('handler_failed');}};
  const beat=()=>feed({kind:'ext_heartbeat',ts:this.now()});
  ws.on('error',()=>{this.count('ingest.invalid');this.count('frame_error');});
  ws.on('message',(data,binary)=>{
   const now=this.now();while(times.length&&now-times[0]>=1000)times.shift();if(times.length>=20){this.count('rate_limited');return;}times.push(now);
   let value:Record<string,unknown>;try{if(binary)throw Error();value=JSON.parse(data.toString());if(!value||typeof value!=='object')throw Error();}catch{this.count('ingest.invalid');return;}
   if(value.kind==='hello'){
    if(typeof value.windowId!=='string'||!/^[\w-]{1,64}$/.test(value.windowId)){this.count('ingest.invalid');return;}
    windowId=value.windowId;
    if(!this.ext.has(ws)){this.ext.add(ws);if(this.ext.size===1)this.options.onConnection?.('vscode',true);}
    this.count('auth_success');beat();send({kind:'welcome',ackedUpTo:this.ledger.ackedUpTo(windowId),cfg:{heartbeatSec:5}});
    for(const state of [this.extState,this.extDigest])if(state)ws.send(state);
   }else if(!windowId)this.count('ingest.invalid');
   else if(value.kind==='events'){beat();const {messages,upTo}=this.ledger.accept(windowId,value.events);messages.forEach(feed);send({kind:'ack',batchId:value.batchId,upTo});}
   else if(value.kind==='ping'){beat();send({kind:'pong'});}
   else if(value.kind!=='feedback')this.count('ingest.invalid');
  });
  ws.on('close',()=>{if(this.ext.delete(ws)&&this.ext.size===0)this.options.onConnection?.('vscode',false);});
 }
 private broadcastExt(message:string){for(const ws of this.ext)if(ws.readyState===WebSocket.OPEN)ws.send(message);}
 /** Tells VS Code whether a focus period is on, so its status bar matches the laptop. */
 sendFocus(focus:'normal'|'deep',leaseMs:number){this.extState=JSON.stringify({kind:'state',focus,leaseMs,version:++this.extVersion});this.broadcastExt(this.extState);}
 /** Sends the held notifications as categories only. */
 sendDigest(items:{id:string;category:string;ts:number}[]){const next=JSON.stringify({kind:'digest',items:items.slice(0,50)});if(next===this.extDigest)return;this.extDigest=next;this.broadcastExt(next);}
 async close(){if(this.closed)return;this.closed=true;for(const ws of [...this.wss.clients,...this.extWss.clients])ws.terminate();await new Promise<void>(resolve=>this.wss.close(()=>this.extWss.close(()=>this.http.close(()=>resolve()))));}
}
