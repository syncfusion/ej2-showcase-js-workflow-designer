// Browser flow checks. Not part of `npm test`: needs `npm i --no-save playwright`, then
// `npx playwright install chromium`, and a production build (`npx webpack --mode production`) served from dist/ on port 8099.
import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const base = 'http://localhost:8099/';
const result = (name, ok, extra) => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' ' + extra : ''));
const nameOf = () => page.evaluate(() => JSON.parse(document.querySelector('.e-workflow-designer').ej2_instances[0].saveWorkflow()).name);
const rename = (n) => page.evaluate(async (n) => {
    const d = document.querySelector('.e-workflow-designer').ej2_instances[0];
    const j = JSON.parse(d.saveWorkflow()); j.name = n; j.workflowSteps.filter((s) => s.customStepId === 'github-incident').forEach((s) => { s.props.token = 'ghp_SECRET'; });
    await d.loadWorkflow(JSON.stringify(j));
}, n);
const click = (label) => page.locator('.actionbar button', { hasText: label }).click();

await page.goto(base + '#/build/incident-commander');
await page.waitForSelector('.actionbar button:has-text("Save Changes")', { timeout: 15000 });
const original = await nameOf();
result('template opens with action bar', true, original);

await rename('Edited flow');
await click('Save Changes');
await page.waitForTimeout(500);
result('save toast shown', (await page.locator('.toast, [role=status], .e-toast').allTextContents()).join(' ').includes('Changes saved'));
result('save is in memory store (not localStorage with token)', !(await page.evaluate(() => JSON.stringify({ ...localStorage }).includes('ghp_SECRET'))));

await page.evaluate(() => { location.hash = '#/'; });
await page.waitForTimeout(800);
await page.goto(base + '#/build/incident-commander');
await page.waitForTimeout(2500);
await page.waitForSelector('.actionbar button:has-text("Save Changes")');
result('saved edit reloads (same page session)', (await nameOf()) === 'Edited flow', await nameOf());

await rename('Unsaved draft');
const [dialogPrevented] = await Promise.all([
    page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })
]);
result('unload warning on unsaved edits', dialogPrevented);
await page.locator('.actionbar button', { hasText: 'Template gallery' }).click();
await page.waitForTimeout(800);
await page.evaluate(() => { location.hash = '#/build/incident-commander'; });
await page.waitForSelector('.actionbar button:has-text("Save Changes")');
await page.waitForTimeout(1500);
result('draft restored after leaving', (await nameOf()) === 'Unsaved draft', await nameOf());
result('token not persisted in saved workflow', !(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('ghp_SECRET'))));

await click('Reset Workflow');
await page.waitForSelector('[role=alertdialog], .e-dialog:has-text("Reset")', { timeout: 5000 });
await page.locator('.e-dialog button', { hasText: /^Reset workflow$/ }).click();
await page.waitForTimeout(2000);
result('reset restores original', (await nameOf()) === original, await nameOf());

// AI Assist overlay
await page.evaluate(() => { location.hash = '#/'; });
await page.waitForTimeout(1500);
await page.locator('text=AI Assist').first().click();
await page.waitForTimeout(1000);
result('AI Assist opens with overlay', await page.evaluate(() => document.body.classList.contains('ai-open')));
await page.keyboard.press('Escape');
await page.waitForTimeout(800);
result('Escape closes AI Assist', !(await page.evaluate(() => document.body.classList.contains('ai-open'))));

// Monitor
await page.goto(base + '#/monitor');
await page.waitForTimeout(1000);
result('monitor empty state', (await page.locator('body').innerText()).includes('No runs yet'));
// unknown route redirect + scratch
await page.goto(base + '#/nowhere');
await page.waitForTimeout(800);
result('unknown route goes home', await page.evaluate(() => location.hash === '#/' || location.hash === ''));
await page.goto(base + '#/build/scratch');
await page.waitForTimeout(3000);
result('scratch redirects to scratch-N', await page.evaluate(() => /#\/build\/scratch-/.test(location.hash)), await page.evaluate(() => location.hash));
console.log('PAGE ERRORS', JSON.stringify(errors));
await browser.close();
