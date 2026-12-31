// Side-by-side check: a build of the React sample served on port 8098, this build on 8099.
// Writes screenshots to /tmp/pw; compare their pixels with pixelmatch.
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const browser = await chromium.launch();
const targets = { react: 'http://localhost:8098/', js: 'http://localhost:8099/' };
const routes = ['', '#/build/support-ticket-routing', '#/build/incident-commander', '#/build/inventory', '#/monitor'];
const sizes = [1280, 768, 375];
let diffs = 0;
for (const w of sizes) {
    for (const route of routes) {
        const out = {};
        for (const [k, base] of Object.entries(targets)) {
            const page = await browser.newPage({ viewport: { width: w, height: 800 } });
            await page.goto(base + route);
            await page.waitForTimeout(4500);
            // ignore volatile things: toasts, caret/animation, license banner
            await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}.e-toast-container,.e-toast{display:none!important}' });
            await page.waitForTimeout(300);
            out[k] = await page.evaluate(() => {
                const q = (s) => [...document.querySelectorAll(s)];
                const rect = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(','); };
                return {
                    body: document.body.className,
                    text: document.body.innerText.replace(/\s+/g, ' ').replace(/trial version[^.]*\.[^.]*\./, '').trim(),
                    buttons: q('button').map((b) => b.textContent.trim()).filter(Boolean).join('|'),
                    header: rect('.app-header'), main: rect('.app-main'), actionbar: rect('.actionbar'), designer: rect('.e-workflow-designer'),
                    cards: q('.gallery-card').length, steps: q('.e-workflow-designer svg g[id*="_content_groupElement"]').length,
                    overflowX: document.documentElement.scrollWidth > window.innerWidth
                };
            });
            await page.screenshot({ path: `/tmp/pw/cmp-${k}-${w}-${route.replace(/\W/g, '_') || 'home'}.png` });
            await page.close();
        }
        const keys = Object.keys(out.react).filter((key) => JSON.stringify(out.react[key]) !== JSON.stringify(out.js[key]));
        if (keys.length) diffs++;
        console.log(w, route || '/', keys.length ? 'DIFF ' + keys.join(',') : 'same');
        for (const key of keys) console.log('   ', key, '\n      react:', String(JSON.stringify(out.react[key])).slice(0, 300), '\n      js:   ', String(JSON.stringify(out.js[key])).slice(0, 300));
    }
}
console.log('routes with differences:', diffs);
await browser.close();
