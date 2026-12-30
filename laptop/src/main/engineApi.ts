/** The engine routes the panel may use. Everything else, including every wipe route, stays out of its reach. */
const READ=new Set([
 '/v1/insights/human-summary','/v1/insights/context-snapshot','/v1/insights/held-notifications','/v1/insights/weekly-wrapped',
 '/v1/flow/parked-tabs','/v1/flow/shared-desk-items','/v1/flow/compile-shield','/v1/flow/call-state',
 '/v1/wellbeing/circadian','/v1/system/update-check','/v1/flow/nudge',
 '/profile/focus','/profile/interruptions','/profile/fragmentation','/twin/maturity','/policy/cache','/simulate/apps',
]);
const WRITE=new Set(['/whatif','/v1/flow/park-tab/consume','/v1/flow/shared-desk-items/consume','/v1/flow/nudge/answer']);

export interface EngineCall{method:'GET'|'POST';path:string;body?:unknown}

export function parseEngineCall(value:unknown):EngineCall|null{
 if(!value||typeof value!=='object')return null;
 const {method,path,body}=value as Record<string,unknown>;
 if(typeof path!=='string'||path.length>300||!/^\/[\w\-/%.]*(\?[\w\-=&%.]*)?$/.test(path)||path.includes('..'))return null;
 const route=path.split('?')[0];
 if(method==='GET'&&(READ.has(route)||/^\/replay\/[^/]+$/.test(route)))return {method,path};
 if(method==='POST'&&WRITE.has(route)&&body!==null&&typeof body==='object')return {method,path,body};
 return null;
}

/** Only ordinary web links leave the app, never file:, javascript: or app-specific schemes. */
export function isWebLink(value:unknown):value is string{
 if(typeof value!=='string')return false;
 try{const url=new URL(value);return (url.protocol==='https:'||url.protocol==='http:')&&!url.username&&!url.password;}catch{return false;}
}
