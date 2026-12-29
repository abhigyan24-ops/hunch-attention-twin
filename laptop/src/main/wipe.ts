import * as fs from 'node:fs';
import path from 'node:path';

/**
 * "Delete all my data". Files are removed at the next start, before anything has opened them:
 * Windows does not let a file go while the app or the engine still holds it.
 */
const MARKER='delete-all-data';

export function requestWipe(userData:string){fs.writeFileSync(path.join(userData,MARKER),'');}

/** Returns true when a requested wipe ran. */
export function wipeIfRequested(userData:string,home:string):boolean{
 if(!fs.existsSync(path.join(userData,MARKER)))return false;
 const targets=[...fs.readdirSync(userData).filter(name=>name!==MARKER).map(name=>path.join(userData,name)),path.join(home,'.dhyan'),path.join(home,'.hunch')];
 for(const target of [...targets,path.join(userData,MARKER)]){
  // A file the system still holds is skipped rather than stopping the rest.
  try{fs.rmSync(target,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch(error){console.warn('[Dhyan] Could not delete',path.basename(target),(error as Error).message);}
 }
 return true;
}
