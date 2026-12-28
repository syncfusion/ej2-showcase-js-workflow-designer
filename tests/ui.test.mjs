import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => { installDom('http://localhost/#/'); });

test('router: matches static, parameterised and fallback routes', async () => {
    const { matchRoute } = await import('../src/router.js');
    const routes = [{ pattern: '/' }, { pattern: '/build/:id' }, { pattern: '/monitor' }, { pattern: '*' }];
    assert.equal(matchRoute(routes, '/').route, routes[0]);
    const built = matchRoute(routes, '/build/a%20b');
    assert.equal(built.route, routes[1]);
    assert.equal(built.params.id, 'a b');
    assert.equal(matchRoute(routes, '/monitor').route, routes[2]);
    assert.equal(matchRoute(routes, '/other/x').route, routes[3]);
});

test('dom helper: text children are never parsed as HTML', async () => {
    const { h } = await import('../src/dom.js');
    const node = h('p', { class: 'a' }, '<img src=x>', null, ['b']);
    assert.equal(node.className, 'a');
    assert.equal(node.querySelector('img'), null);
    assert.equal(node.textContent, '<img src=x>b');
});

test('step cards: each template builds a card element for every state', async () => {
    const { TEMPLATES } = await import('../src/templates/index.js');
    for (const t of TEMPLATES) {
        const def = t.workflow();
        const factory = t.stepTemplate((id) => id === String(def.workflowSteps[0].id));
        for (const state of ['Idle', 'Running', 'Completed', 'Failed']) {
            const card = factory({ step: def.workflowSteps[0], state: state });
            assert.ok(card instanceof globalThis.HTMLElement, t.id + ' ' + state);
            assert.ok(/--selected/.test(card.className));
        }
    }
});

test('header: marks the page in the navigation', async () => {
    const { createHeader } = await import('../src/components/header.js');
    const header = createHeader();
    const [templates, monitor] = header.element.querySelectorAll('.app-nav a');
    header.update('/monitor/run-1');
    assert.equal(monitor.getAttribute('aria-current'), 'page');
    assert.equal(templates.getAttribute('aria-current'), null);
    header.update('/');
    assert.equal(templates.getAttribute('aria-current'), 'page');
});
