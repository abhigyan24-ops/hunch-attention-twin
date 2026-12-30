import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const root=fileURLToPath(new URL('../',import.meta.url)),outfile=path.join(root,`out/test/pairing-link-${process.pid}.mjs`);
await build({entryPoints:[path.join(root,'src/shared/pairingLink.ts')],outfile,bundle:true,platform:'node',format:'esm'});
const {pairingLink}=await import(pathToFileURL(outfile));

test('the QR code carries the code and every way to reach the relay',()=>{
 // The phone's PairingLinkTest reads these same strings.
 assert.equal(pairingLink('ABC234','wss://hunch-relay.example.workers.dev/ws',[]),'hunch://pair?c=ABC234&r=wss%3A%2F%2Fhunch-relay.example.workers.dev%2Fws');
 assert.equal(pairingLink('ABC234','local',['192.168.1.7:47823','10.0.0.5:47823']),'hunch://pair?c=ABC234&r=ws%3A%2F%2F192.168.1.7%3A47823%2Fws&r=ws%3A%2F%2F10.0.0.5%3A47823%2Fws');
 assert.equal(pairingLink('ABC234','local',[]),null);
 assert.equal(pairingLink('','wss://x/ws',[]),null);
});
