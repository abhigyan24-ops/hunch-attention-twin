import dgram from 'node:dgram';
import {createHash,createHmac} from 'node:crypto';
import {isPrivateAddress} from './localRelay';

/**
 * Lets the phone find this computer on the Wi-Fi, so nobody has to type an address.
 * Finding grants nothing. A new phone still needs the code and the matching digits.
 * A paired phone asks with a hash of its session, and only trusts an answer signed with the pairing key.
 */
export interface DiscoveryOptions{port:number;relayPort:number;host?:string;pairingOpen:()=>boolean;paired:()=>{sid:string;PK:Buffer}|null;allowed?:(ip:string)=>boolean}
export interface Discovery{port:number;close():Promise<void>}

export const findHash=(sid:string,nonce:string)=>createHash('sha256').update(`hunch-find|${sid}|${nonce}`).digest('hex');
export const hereProof=(PK:Buffer,nonce:string,port:number)=>createHmac('sha256',PK).update(`hunch-here|${nonce}|${port}`).digest('base64');

/** The answer to one question, or null to stay silent. */
export function answer(data:Buffer,options:DiscoveryOptions):string|null{
 if(data.length>512)return null;
 let q:{hunch?:unknown;find?:unknown;n?:unknown};
 try{q=JSON.parse(data.toString('utf8'));}catch{return null;}
 if(!q||q.hunch!==1||typeof q.find!=='string')return null;
 if(q.find==='pair')return options.pairingOpen()?JSON.stringify({hunch:1,here:options.relayPort}):null;
 const own=options.paired();
 if(!own||typeof q.n!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(q.n)||q.find!==findHash(own.sid,q.n))return null;
 return JSON.stringify({hunch:1,here:options.relayPort,proof:hereProof(own.PK,q.n,options.relayPort)});
}

export function startDiscovery(options:DiscoveryOptions):Promise<Discovery>{
 const socket=dgram.createSocket({type:'udp4'});
 const allowed=options.allowed??isPrivateAddress;
 let windowStart=0,count=0;
 socket.on('message',(data,from)=>{
  const now=Date.now();if(now-windowStart>=1000){windowStart=now;count=0;}
  if(++count>20||!allowed(from.address))return;
  const reply=answer(data,options);if(reply)socket.send(reply,from.port,from.address,()=>{});
 });
 return new Promise((resolve,reject)=>{
  socket.once('error',error=>{socket.close();reject(error);});
  socket.bind(options.port,options.host??'0.0.0.0',()=>{
   socket.removeAllListeners('error');socket.on('error',()=>{});
   let closing:Promise<void>|undefined;
   resolve({port:socket.address().port,close:()=>closing??=new Promise<void>(done=>socket.close(()=>done()))});
  });
 });
}
