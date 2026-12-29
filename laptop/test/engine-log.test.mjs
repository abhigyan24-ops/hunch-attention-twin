import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const result=await build({entryPoints:[fileURLToPath(new URL('../src/main/sidecar.ts',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false});
const {engineProblems}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));

test('routine engine lines are not logged as warnings, even in colour',()=>{
 assert.equal(engineProblems('\x1b[32mINFO\x1b[0m:     Started server process [\x1b[36m12\x1b[0m]\r\nINFO:     Waiting for application startup.\n'),'');
 assert.equal(engineProblems('\x1b[32mINFO\x1b[0m:     ok\n\x1b[31mERROR\x1b[0m:    it broke\n'),'ERROR:    it broke');
});
