/** Starts a session by itself after a stretch of steady work, when the person turned that on. */
export const AUTO_AFTER_MS=10*60_000,AUTO_GAP_MS=2*60_000,AUTO_COOLDOWN_MS=45*60_000,AUTO_PLANNED_MIN=45;

export class AutoFocus{
 private since:number|null=null;private lastWork=0;private quietUntil=0;private hadSession=false;
 /** Call every few seconds. Returns true when a session should start now. */
 tick(now:number,input:{enabled:boolean;inSession:boolean;working:boolean}):boolean{
  if(input.inSession){this.hadSession=true;this.since=null;return false;}
  // Someone who just ended a session is not put straight back into one.
  if(this.hadSession){this.hadSession=false;this.quietUntil=now+AUTO_COOLDOWN_MS;}
  if(!input.enabled||now<this.quietUntil){this.since=null;return false;}
  // A sleeping computer leaves a hole in the ticks, which is not work.
  if(this.since!==null&&now-this.lastWork>AUTO_GAP_MS)this.since=null;
  if(!input.working)return false;
  this.since??=now;this.lastWork=now;
  if(now-this.since<AUTO_AFTER_MS)return false;
  this.since=null;this.quietUntil=now+AUTO_COOLDOWN_MS;return true;
 }
}
