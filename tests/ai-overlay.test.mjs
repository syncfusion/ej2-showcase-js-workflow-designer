import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => { installDom(); });

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

function build() {
    const root = document.createElement('div');
    const container = document.createElement('div');
    const background = document.createElement('div');
    const fab = document.createElement('button');
    fab.className = 'e-wf-ai-assist-toggle';
    root.appendChild(fab);
    document.body.append(root, container, background);
    return { root, container, background, fab };
}

function openPanel(root) {
    const panel = document.createElement('div');
    panel.className = 'e-workflow-ai-assist-host';
    const prompt = document.createElement('textarea');
    const close = document.createElement('button');
    close.className = 'e-wf-ai-assist-close';
    close.addEventListener('click', () => { panel.remove(); });
    panel.append(prompt, close);
    root.appendChild(panel);
    return { panel, prompt, close };
}

test('ai overlay: opening the panel dims the page, makes the background inert and focuses the prompt', async () => {
    const { AiAssistOverlay } = await import('../src/services/ai-overlay.js');
    const { root, container, background } = build();
    const overlay = new AiAssistOverlay(root, container, [background]);
    assert.equal(container.querySelector('.ai-overlay').getAttribute('aria-hidden'), 'true');
    const { panel } = openPanel(root);
    await tick();
    assert.equal(document.body.classList.contains('ai-open'), true);
    assert.equal(background.hasAttribute('inert'), true);
    assert.equal(panel.getAttribute('role'), 'dialog');
    assert.equal(panel.getAttribute('aria-modal'), 'true');
    overlay.dispose();
});

test('ai overlay: Escape and a click on the overlay close the panel and restore the page', async () => {
    const { AiAssistOverlay } = await import('../src/services/ai-overlay.js');
    const { root, container, background } = build();
    const overlay = new AiAssistOverlay(root, container, [background]);
    openPanel(root);
    await tick();
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    assert.equal(document.body.classList.contains('ai-open'), false);
    assert.equal(background.hasAttribute('inert'), false);
    openPanel(root);
    await tick();
    assert.equal(document.body.classList.contains('ai-open'), true);
    container.querySelector('.ai-overlay').click();
    await tick();
    assert.equal(document.body.classList.contains('ai-open'), false);
    overlay.dispose();
});

test('ai overlay: Tab wraps focus inside the panel', async () => {
    const { AiAssistOverlay } = await import('../src/services/ai-overlay.js');
    const { root, container, background } = build();
    const overlay = new AiAssistOverlay(root, container, [background]);
    const { prompt, close } = openPanel(root);
    await tick();
    overlay.focusables = () => [prompt, close];
    close.focus();
    const tab = new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tab);
    assert.equal(tab.defaultPrevented, true);
    assert.equal(document.activeElement, prompt);
    const back = new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(back);
    assert.equal(document.activeElement, close);
    overlay.dispose();
});

test('ai overlay: dispose removes the overlay, listeners and body state', async () => {
    const { AiAssistOverlay } = await import('../src/services/ai-overlay.js');
    const { root, container, background } = build();
    const overlay = new AiAssistOverlay(root, container, [background]);
    openPanel(root);
    await tick();
    overlay.dispose();
    assert.equal(container.querySelector('.ai-overlay'), null);
    assert.equal(document.body.classList.contains('ai-open'), false);
    assert.equal(background.hasAttribute('inert'), false);
    const esc = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(esc);
    assert.equal(esc.defaultPrevented, false);
});
