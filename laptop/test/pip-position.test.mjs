import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';import {fileURLToPath} from 'node:url';
const result=await build({entryPoints:[fileURLToPath(new URL('../src/pet/positionStore.ts',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false});
const {restorePosition,savePosition,springStep,dragVelocity,decayVelocity}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const displays=[{id:1,x:0,y:0,width:1000,height:800},{id:2,x:1000,y:0,width:1200,height:900}],size={width:200,height:230};
test('restores normalized coordinates across resolution changes and falls back from a removed display',()=>{const saved=savePosition(1400,300,displays[1],size);assert.equal(restorePosition(saved,displays,size).x,1400);assert.deepEqual(restorePosition(saved,[displays[0]],size),{x:800,y:570,displayId:1});assert.equal(restorePosition(saved,[{...displays[1],width:800}],size).displayId,2);});
test('corrupt positions clamp to visible primary work area',()=>{for(const bad of [null,{displayId:1,relX:NaN,relY:0},{displayId:1,relX:-2,relY:1},'text'])assert.deepEqual(restorePosition(bad,displays,size),{x:800,y:570,displayId:1});});
test('spring approaches target without overshoot; velocity ignores stale samples',()=>{let x=0,v=0;for(let i=0;i<1000;i++){({position:x,velocity:v}=springStep(x,v,100,12,.016));assert.ok(x<=100+1e-6);}assert.ok(Math.abs(x-100)<.01);assert.deepEqual(dragVelocity([{x:0,y:0,ts:0},{x:10,y:0,ts:40}]),{vx:250,vy:0});assert.ok(decayVelocity(100,.016)<100);});

test('a drag reaches every edge and crosses to the next monitor',async()=>{
 const {clampToDisplays}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
 const two=[{id:1,x:0,y:0,width:1920,height:1040},{id:2,x:1920,y:-200,width:1280,height:980}],box={width:140,height:120};
 const at=(x,y)=>{const p=clampToDisplays(x,y,two,box);return [p.x,p.y,p.display.id];};
 assert.deepEqual(at(-500,-500),[0,0,1]);
 assert.deepEqual(at(1700,2000),[1700,920,1]);
 assert.deepEqual(at(1830,100),[1780,100,1]);
 assert.deepEqual(at(1900,100),[1920,100,2]);
 assert.deepEqual(at(9000,-900),[3060,-200,2]);
 assert.equal(clampToDisplays(0,0,[],box),null);
});
