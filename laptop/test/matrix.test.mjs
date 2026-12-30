import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const result=await build({entryPoints:[fileURLToPath(new URL('../src/pet/MatrixCore.tsx',import.meta.url))],bundle:true,format:'cjs',platform:'node',external:['react'],write:false});
const module={exports:{}};new Function('module','exports','require',result.outputFiles[0].text)(module,module.exports,()=>({}));
const {matrixFrame,COLS,ROWS}=module.exports;

test('every mood and timer draws inside the panel',()=>{
 for(const emotion of ['CURIOUS','FOCUSED','HAPPY','SLEEPY','DISTRACTED','SURPRISED','POUTING'])for(const timer of [null,{secondsLeft:1453,done:.4},{secondsLeft:-5,done:9},{secondsLeft:1e6,done:0}]){
  const frame=matrixFrame({emotion,timer},12.3);
  assert.equal(frame.length,COLS*ROWS);
  assert.ok(frame.every(v=>v>=0&&v<=1));
  assert.ok(frame.some(v=>v===1)||frame.some(v=>v>.3));
 }
});
test('the progress row follows the session',()=>{
 const row=done=>matrixFrame({emotion:'FOCUSED',timer:{secondsLeft:60,done}},0).slice((ROWS-1)*COLS).filter(v=>v>.5).length;
 assert.equal(row(0),0);assert.equal(row(1),COLS);assert.ok(row(.5)>13&&row(.5)<18);
});
test('a session over 99 minutes shows all three digits',()=>{
 const at=minutes=>matrixFrame({emotion:'FOCUSED',timer:{secondsLeft:minutes*60,done:0}},0);
 assert.notDeepEqual(at(119),at(99));
 // The last column is only lit when the sixth character is drawn.
 const last=frame=>Array.from({length:ROWS-1},(_,y)=>frame[y*COLS+COLS-1]).some(v=>v>0);
 assert.ok(last(at(120))||last(matrixFrame({emotion:'FOCUSED',timer:{secondsLeft:119*60+52,done:0}},0)));
 assert.equal(last(at(25)),false);
});
