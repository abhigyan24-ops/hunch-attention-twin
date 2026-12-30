# Hunch relay on Cloudflare

Passes frames between one laptop and one phone so they can sync on any network. The two ends encrypt
everything, so the relay sees room IDs, message sizes and timing, not contents. It runs on Cloudflare's
free plan, which has a daily request limit.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/abhigyan24-ops/hunch-attention-twin/tree/main/relay-worker)

After it deploys, the address is `wss://<name>.<your-account>.workers.dev/ws`. Put it in
`HOSTED_RELAY` in [laptop/src/shared/pairingLink.ts](../laptop/src/shared/pairingLink.ts) and rebuild the
desktop app. `https://<name>.<your-account>.workers.dev/healthz` should answer `ok`.

```sh
npm ci
npm test       # runs the relay locally, with no account
npm run deploy # or use the button above
```
