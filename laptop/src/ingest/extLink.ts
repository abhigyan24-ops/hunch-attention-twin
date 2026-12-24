import type {EditMessage,FeedMessage,ResumeMessage,VsCodeStateMessage} from './types';

/** Longest batch the extension sends is 200 events of well under 1 KB each. */
export const EXT_MAX_PAYLOAD=256*1024;
const MAX_EVENTS=200;
const MAX_WINDOWS=32;

const count=(value:unknown):number=>typeof value==='number'&&Number.isFinite(value)&&value>0?Math.round(value):0;
const isRecord=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);

/**
 * Turns one VS Code event into the feed messages the pipeline already understands.
 * Only named numeric fields are read, so nothing else in an event can get through.
 */
export function translateExtEvent(event:unknown):FeedMessage[]{
 if(!isRecord(event)||typeof event.ts!=='number'||!Number.isFinite(event.ts)||event.ts<0)return [];
 const ts=Math.round(event.ts);
 if(event.type==='ed_summary'){
  const durMs=count(event.durMs);if(!durMs)return [];
  const edits=['typingChars','deletions','undo','redo','pasteLike','bulk'].reduce((sum,key)=>sum+count(event[key]),0);
  const errors=count(event.diagErr),focused=count(event.focusedMs)>0;
  const burst:EditMessage={kind:'edit_burst',ts,editsPerMin:Math.min(2000,Math.round(edits*60000/durMs)),saves:count(event.saves),errors,warnings:count(event.diagWarn),windowSec:Math.max(5,Math.min(120,Math.round(durMs/1000)))};
  const state:VsCodeStateMessage={kind:'vscode_state',ts,windowFocused:focused,debugging:event.debugActive===true,
   state:!focused?'idle_open':errors>=3&&edits<5?'stuck':count(event.activeMs)>0||edits>0?'flowing':'idle_open'};
  return [burst,state];
 }
 if(event.type==='ed_resume'&&event.resumed===true){
  const resume:ResumeMessage={kind:'resume_first_edit',ts,delayMs:Math.min(3600000,count(event.lagMs))};
  return [resume];
 }
 return [];
}

/** Remembers what each VS Code window already delivered, so a reconnect never counts an event twice. */
export class ExtLedger{
 private acked=new Map<string,number>();
 ackedUpTo(windowId:string):number{return this.acked.get(windowId)??0;}
 accept(windowId:string,events:unknown):{messages:FeedMessage[];upTo:number}{
  let upTo=this.ackedUpTo(windowId);const messages:FeedMessage[]=[];
  for(const event of Array.isArray(events)?events.slice(0,MAX_EVENTS):[]){
   if(!isRecord(event)||!Number.isSafeInteger(event.seq)||(event.seq as number)<=upTo)continue;
   upTo=event.seq as number;messages.push(...translateExtEvent(event));
  }
  this.acked.delete(windowId);this.acked.set(windowId,upTo);
  if(this.acked.size>MAX_WINDOWS)this.acked.delete(this.acked.keys().next().value as string);
  return {messages,upTo};
 }
}
