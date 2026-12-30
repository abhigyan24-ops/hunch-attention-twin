/**
 * The relay on the internet that new pairings use, so the phone works on any network.
 * It is relay-worker/ and passes only encrypted frames. Set to '' to keep pairing on the local Wi-Fi.
 */
export const HOSTED_RELAY:string='wss://hunch-attention-twin.s-24-gyani.workers.dev/ws';

/** What the QR code on the Connect screen says: the pairing code and every address the relay answers on. */
export function pairingLink(code:string,relayUrl:string,phoneAddresses:string[]):string|null{
 const relays=relayUrl==='local'?phoneAddresses.map(address=>`ws://${address}/ws`):relayUrl?[relayUrl]:[];
 if(!code||!relays.length)return null;
 return `hunch://pair?c=${encodeURIComponent(code)}${relays.map(url=>`&r=${encodeURIComponent(url)}`).join('')}`;
}
