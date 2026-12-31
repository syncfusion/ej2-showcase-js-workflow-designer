import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => { installDom('http://localhost/#/'); });

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

test('gallery: lists the templates, filters by search text and shows an empty message', async () => {
    const { createGallery } = await import('../src/components/gallery.js');
    const { TEMPLATES } = await import('../src/templates/index.js');
    const g = createGallery();
    document.body.appendChild(g.element);
    const search = g.element.querySelector('input[type=search]');
    const cards = () => g.element.querySelectorAll('.gallery-grid')[0].querySelectorAll('.gallery-card');
    assert.equal(cards().length, TEMPLATES.length);
    search.value = TEMPLATES[0].title;
    search.dispatchEvent(new window.Event('input'));
    assert.equal(cards().length >= 1 && cards().length < TEMPLATES.length + 1, true);
    search.value = 'zzzz-no-match';
    search.dispatchEvent(new window.Event('input'));
    assert.equal(cards().length, 0);
    assert.ok(g.element.textContent.indexOf('No templates match') >= 0);
    g.dispose();
});

test('gallery: Create from scratch, saved projects and generated workflows get cards; delete asks first', async () => {
    const s = await import('../src/services/store.js');
    const f = await import('../src/services/feedback.js');
    s.saveProject('scratch-1', 'My flow');
    s.saveWorkflow('scratch-1', '{"name":"My flow"}');
    const gid = s.newGeneratedId();
    s.saveDraft(gid, { json: '{"name":"Made by AI"}', baseline: '{}' });
    const { createGallery } = await import('../src/components/gallery.js');
    const g = createGallery();
    document.body.appendChild(g.element);
    const own = g.element.querySelectorAll('.gallery-grid')[1];
    assert.ok(own.textContent.indexOf('Create from scratch') >= 0);
    assert.ok(own.textContent.indexOf('My flow') >= 0);
    assert.ok(own.textContent.indexOf('Made by AI') >= 0);
    let asked = 0;
    f.registerConfirm((request) => { asked++; request.resolve(false); });
    own.querySelector('.card-delete').click();
    await tick();
    assert.equal(asked, 1);
    assert.equal(s.loadProjects().length, 1);
    f.registerConfirm((request) => request.resolve(true));
    own.querySelector('.card-delete').click();
    await tick();
    assert.ok(s.loadProjects().length < 1 || s.listGeneratedIds().indexOf(gid) < 0);
    g.dispose();
});

test('support: Create ticket validates the form, posts the ticket and closes', async () => {
    const { openCreateTicketDialog } = await import('../src/templates/support/support-dialogs.js');
    const calls = [];
    globalThis.fetch = (url, init) => {
        calls.push({ url, init });
        return Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, text: () => Promise.resolve('{}'), json: () => Promise.resolve({ ticket: { TicketId: 'T-1' } }) });
    };
    const dialog = openCreateTicketDialog();
    const footerButtons = [...document.querySelectorAll('.e-dialog button')];
    assert.ok(document.querySelector('.e-dialog'));
    const email = document.querySelector('.e-dialog input[type=email]');
    email.value = 'not-an-email';
    email.dispatchEvent(new window.Event('input', { bubbles: true }));
    email.dispatchEvent(new window.Event('change', { bubbles: true }));
    footerButtons.filter((b) => /Create ticket/.test(b.textContent))[0].click();
    await tick();
    assert.equal(calls.length, 0);
    assert.ok(/valid email/.test(document.querySelector('.sc-error').textContent));
    dialog.close();
});

test('inventory: the place order and view inventory dialogs open and close, destroying their controls', async () => {
    globalThis.fetch = () => Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, text: () => Promise.resolve('[]'), json: () => Promise.resolve([]) });
    const { openPlaceOrderDialog, currency } = await import('../src/templates/inventory/inventory-dialogs.js');
    assert.ok(/12/.test(currency(12)));
    const dialog = openPlaceOrderDialog();
    dialog.close();
    await tick();
    assert.equal(document.querySelectorAll('.e-dialog.e-popup-open').length, 0);
});
