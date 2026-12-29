import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {BrowserWindow} from 'electron';
import {screen} from 'electron';
import {clampToDisplays,restorePosition,savePosition,springStep,type PetPosition} from '../pet/positionStore';
import {PET_BOX,PET_WINDOW} from '../shared/petGeometry';

/** Only normalized geometry is stored; never foreground window data.
 * Every position here is Pip's own box. The window around it may hang off the screen, so Pip can reach each edge. */
export class PetPositionController {
 locked=false;
 private file:string;
 private saved:PetPosition|null=null;
 private write=Promise.resolve();
 private animation:ReturnType<typeof setInterval>|null=null;
 private velocityX=0;private velocityY=0;private lastFrame=0;
 constructor(directory:string,private window:BrowserWindow){this.file=join(directory,'pip-position.json');}
 async load(){try{this.saved=JSON.parse(await readFile(this.file,'utf8')) as PetPosition;}catch{this.saved=null;}this.restore();}
 private displays(){return screen.getAllDisplays().map(d=>({...d.workArea,id:d.id}));}
 position(){const b=this.window.getBounds();return {x:b.x+PET_BOX.x,y:b.y+PET_BOX.y};}
 // The size is set every time: Windows can grow a window that is only moved between screens with different scaling.
 private place(x:number,y:number){this.window.setBounds({x:x-PET_BOX.x,y:y-PET_BOX.y,...PET_WINDOW});}
 restore(){const next=restorePosition(this.saved,this.displays(),PET_BOX);if(next)this.place(next.x,next.y);}
 moveTo(x:number,y:number){if(this.locked)return;this.stopAnimation();const next=clampToDisplays(x,y,this.displays(),PET_BOX);if(next)this.place(next.x,next.y);}
 save(){const {x,y}=this.position(),next=clampToDisplays(x,y,this.displays(),PET_BOX);if(!next)return;
  this.saved=savePosition(next.x,next.y,next.display,PET_BOX);this.write=this.write.then(()=>writeFile(this.file,JSON.stringify(this.saved),'utf8')).then(()=>{},()=>{});
 }
 springTo(x:number,y:number){if(this.locked)return;this.stopAnimation();this.velocityX=0;this.velocityY=0;this.lastFrame=performance.now();
  this.animation=setInterval(()=>{if(this.window.isDestroyed()){this.stopAnimation();return;}const now=performance.now(),dt=Math.min(.033,(now-this.lastFrame)/1000);this.lastFrame=now;const b=this.position();
   const nx=springStep(b.x,this.velocityX,x,12,dt),ny=springStep(b.y,this.velocityY,y,12,dt);this.velocityX=nx.velocity;this.velocityY=ny.velocity;
   if(Math.abs(x-b.x)<1&&Math.abs(y-b.y)<1&&Math.abs(this.velocityX)+Math.abs(this.velocityY)<10){this.stopAnimation();this.place(x,y);this.save();return;}
   this.place(Math.round(nx.position),Math.round(ny.position));
  },16);
 }
 dock(){const p=this.position(),next=clampToDisplays(p.x,p.y,this.displays(),PET_BOX);if(!next)return;const a=next.display;
  this.springTo(next.x<a.x+a.width/2?a.x+8:a.x+a.width-PET_BOX.width-8,Math.max(a.y+8,Math.min(a.y+a.height-PET_BOX.height-8,next.y)));
 }
 stopAnimation(){if(this.animation)clearInterval(this.animation);this.animation=null;}
 reset(){this.saved=null;this.restore();}
 async flush(){this.stopAnimation();await this.write;}
}
