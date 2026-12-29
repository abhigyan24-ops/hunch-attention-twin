// Renders docs/assets/social-card.png, the picture shown when the site is shared.
// Needs Playwright with Chromium: npx playwright install chromium
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('../../docs/assets/social-card.png', import.meta.url));
const mark = readFileSync(new URL('../../brand/hunch-mark.svg', import.meta.url), 'utf8');
const card = `<style>
  body{margin:0;width:1200px;height:630px;background:radial-gradient(circle at 85% 20%,#0f3e35,#0B0D10 60%);
       color:#fff;font-family:'JetBrains Mono','DejaVu Sans Mono',monospace;position:relative}
  main{position:absolute;left:80px;top:90px}
  .name{font-size:34px;font-weight:800;color:#93FBE6}
  h1{font-size:68px;line-height:1.08;margin:36px 0;letter-spacing:-2px;width:760px}
  h1 span{color:#93FBE6}
  p{font-size:30px;color:#9AA5B1;margin:0}
  svg{position:absolute;right:80px;top:90px;width:240px}
</style>
<main><div class="name">Hunch</div><h1>Can that notification <span>wait?</span></h1>
<p>Open source · Windows and Android · Runs on your own devices</p></main>
${mark}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(card);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
