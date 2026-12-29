import * as fs from 'node:fs';
import path from 'node:path';
import {format} from 'node:util';

/** A local file of warnings and crashes, so a person with a problem has something to send. It never leaves the computer by itself. */
const MAX_BYTES=1_000_000,MAX_LINE=4000;

/** Keys and tokens must not end up in a file someone may attach to a bug report. */
export function scrub(text:string){
 return text
  .replace(/\b(gsk_[A-Za-z0-9]{8,}|AIza[A-Za-z0-9_-]{20,})/g,'[key]')
  .replace(/((?:token|authorization|api[-_]?key|bearer)["']?\s*[:=]?\s*["']?)[A-Za-z0-9._-]{16,}/gi,'$1[key]')
  .replace(/([A-Za-z]:\\Users\\|\/(?:home|Users)\/)[^\\/\s"']+/g,'$1[user]');
}

export function createErrorLog(directory:string,now:()=>Date=()=>new Date()){
 const file=path.join(directory,'hunch.log');
 return {
  directory,file,
  write(level:'warn'|'error',...parts:unknown[]){
   try{
    fs.mkdirSync(directory,{recursive:true});
    if((fs.statSync(file,{throwIfNoEntry:false})?.size??0)>MAX_BYTES)fs.renameSync(file,`${file}.1`);
    fs.appendFileSync(file,`${now().toISOString()} ${level} ${scrub(format(...parts)).slice(0,MAX_LINE)}\n`);
   }catch{/* Logging must never take the app down. */}
  },
 };
}
