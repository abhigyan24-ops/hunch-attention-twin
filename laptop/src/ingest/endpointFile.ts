import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Where the VS Code extension looks for the running app. */
export const endpointPath=(home=os.homedir())=>path.join(home,'.dhyan','endpoint.json');

/** Written while the app runs. Like Jupyter's runtime file, it sits in the user's own profile and is owner-only. */
export async function writeEndpoint(port:number,token:string,file=endpointPath()):Promise<void>{
 await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});
 const temporary=`${file}.${process.pid}.tmp`;
 await fs.writeFile(temporary,JSON.stringify({v:1,port,token,pid:process.pid,startedAt:Date.now()}),{mode:0o600});
 await fs.rename(temporary,file);
}

/** Removes the file on quit, unless another running copy of the app has replaced it. */
export async function removeEndpoint(file=endpointPath()):Promise<void>{
 try{if(JSON.parse(await fs.readFile(file,'utf8')).pid===process.pid)await fs.unlink(file);}catch{/* already gone */}
}
