import * as fs from 'node:fs';
import path from 'node:path';

/**
 * "Delete all my data". Files are removed at the next start, before anything has opened them:
 * Windows does not let a file go while the app or the engine still holds it.
 */
const MARKER='delete-all-data';
// The single instance lock this very run is holding. It has no user data in it and cannot be deleted.
const KEEP=new Set([MARKER,'lockfile','SingletonLock','SingletonCookie','SingletonSocket']);

export function requestWipe(userData:string){fs.writeFileSync(path.join(userData,MARKER),'');}

/**
 * Returns true when a requested wipe ran. Whatever could not be deleted is written back to the marker,
 * and only that is tried again at the next start, so data made in the meantime is left alone.
 */
export function wipeIfRequested(userData:string,home:string,onFailed:(names:string[])=>void=()=>{},remove=(target:string)=>fs.rmSync(target,{recursive:true,force:true,maxRetries:5,retryDelay:200})):boolean{
 const marker=path.join(userData,MARKER);
 if(!fs.existsSync(marker))return false;
 const all=[...fs.readdirSync(userData).filter(name=>!KEEP.has(name)).map(name=>path.join(userData,name)),path.join(home,'.dhyan'),path.join(home,'.hunch')];
 let left:unknown;try{left=JSON.parse(fs.readFileSync(marker,'utf8'));}catch{}
 const targets=Array.isArray(left)?all.filter(target=>(left as unknown[]).includes(target)):all;
 const failed:string[]=[];
 for(const target of targets){
  // A file the system still holds does not stop the rest.
  try{remove(target);}catch(error){failed.push(target);console.warn('[Dhyan] Could not delete',path.basename(target),(error as Error).message);}
 }
 if(failed.length){fs.writeFileSync(marker,JSON.stringify(failed));onFailed(failed.map(target=>path.basename(target)));}
 else fs.rmSync(marker,{force:true});
 return true;
}
