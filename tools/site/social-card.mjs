// Renders docs/assets/social-card.png, the picture shown when the site is shared.
// Needs Playwright with Chromium: npx playwright install chromium
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = fileURLToPath(new URL('../../docs/assets/social-card.png', import.meta.url));
const card = `<style>
  body{margin:0;width:1200px;height:630px;background:radial-gradient(circle at 85% 20%,#0f3b33,#07090e 60%);
       color:#fff;font-family:'Plus Jakarta Sans',Inter,system-ui,sans-serif;position:relative}
  main{position:absolute;left:80px;top:90px}
  .name{font-size:34px;font-weight:800;color:#34d399}
  h1{font-size:88px;line-height:1.08;margin:36px 0;letter-spacing:-2px;width:760px}
  h1 span{color:#22d3ee}
  p{font-size:30px;color:#94a3b8;margin:0}
  svg{position:absolute;right:80px;top:90px;width:240px}
</style>
<main><div class="name">Hunch</div><h1>Can that notification <span>wait?</span></h1>
<p>Open source · Windows and Android · Runs on your own devices</p></main>
<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#10b981"/><circle cx="11" cy="14" r="2" fill="#fff"/>
<circle cx="21" cy="14" r="2" fill="#fff"/><path d="M12 20q4 3 8 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(card);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
