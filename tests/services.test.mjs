import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => { installDom(); });

const store = () => import('../src/services/store.js');

test('store saves, loads and clears a workflow and its draft', async () => {
    const s = await store();
    s.saveWorkflow('t1', '{"a":1}');
    assert.equal(s.loadWorkflow('t1'), '{"a":1}');
    s.clearSavedWorkflow('t1');
    assert.equal(s.loadWorkflow('t1'), null);
    s.saveDraft('t1', { json: 'x', baseline: 'y' });
    assert.deepEqual(s.loadDraft('t1'), { json: 'x', baseline: 'y' });
    s.clearDraft('t1');
    assert.equal(s.loadDraft('t1'), undefined);
});

test('store keeps the 50 most recent runs, newest first', async () => {
    const s = await store();
    for (let i = 0; i < 55; i++) { s.saveRun({ id: 'run-' + i }); }
    const runs = s.loadRuns();
    assert.equal(runs.length, 50);
    assert.equal(runs[0].id, 'run-54');
});

test('generated and scratch ids are recognised and unique', async () => {
    const s = await store();
    const a = s.newGeneratedId();
    assert.ok(s.isGeneratedId(a));
    assert.ok(s.isGeneratedId('generated'));
    assert.ok(!s.isGeneratedId('inventory'));
    const b = s.newScratchId();
    assert.ok(s.isScratchId(b));
    assert.notEqual(b, s.newScratchId());
});

test('projects: unique names are enforced and removing a project removes its workflow', async () => {
    const s = await store();
    s.saveProject('scratch-1', 'Mine');
    assert.ok(s.projectNameTaken('Mine', 'scratch-2'));
    assert.ok(!s.projectNameTaken('Mine', 'scratch-1'));
    s.saveWorkflow('scratch-1', '{}');
    s.removeProject('scratch-1');
    assert.equal(s.loadProjects().length, 0);
    assert.equal(s.loadWorkflow('scratch-1'), null);
});

test('secrets: sensitive keys are redacted and sensitive step fields emptied', async () => {
    const { isSecretKey, redactSecrets, stripSensitiveFields } = await import('../src/services/secrets.js');
    assert.ok(isSecretKey('apiKey'));
    assert.ok(!isSecretKey('title'));
    assert.equal(JSON.stringify(redactSecrets({ token: 'abc', n: 1 })).indexOf('abc'), -1);
    const def = { workflowSteps: [{ id: 's1', customStepId: 'publish', props: { token: 'secret', keep: 'x' } }] };
    const clean = stripSensitiveFields(def, { publish: ['token'] });
    assert.equal(clean.workflowSteps[0].props.token, '');
    assert.equal(clean.workflowSteps[0].props.keep, 'x');
    assert.equal(def.workflowSteps[0].props.token, 'secret');
});

test('feedback: notify and confirmDialog use the registered hosts', async () => {
    const f = await import('../src/services/feedback.js');
    const seen = [];
    f.registerToast((kind, title, content) => seen.push([kind, title, content]));
    f.notify('info', 'T', 'C');
    assert.deepEqual(seen[0], ['info', 'T', 'C']);
    f.registerConfirm((request) => request.resolve(true));
    assert.equal(await f.confirmDialog('a', 'b', 'c'), true);
    assert.equal(f.escapeHtml('<b>&'), '&lt;b&gt;&amp;');
});

test('webhook: camelCaseKeys lower-cases the first letter of every key', async () => {
    const { camelCaseKeys } = await import('../src/services/webhook.js');
    assert.deepEqual(camelCaseKeys({ TicketId: 'T-1', Email: 'a', already: 1 }), { ticketId: 'T-1', email: 'a', already: 1 });
});

test('backend: unreachable detection', async () => {
    const { looksUnreachable, unreachableMessage } = await import('../src/services/backend.js');
    assert.ok(looksUnreachable('Failed to fetch'));
    assert.ok(!looksUnreachable('Status 400'));
    assert.ok(unreachableMessage().length > 0);
});

test('templates: the gallery lists three templates and finds them, scratch and generated ids', async () => {
    const { TEMPLATES, findTemplate } = await import('../src/templates/index.js');
    assert.equal(TEMPLATES.length, 3);
    TEMPLATES.forEach((t) => {
        assert.equal(findTemplate(t.id), t);
        const def = t.workflow();
        assert.ok(def.workflowSteps.length > 0);
        assert.equal(typeof t.stepTemplate, 'function');
    });
    assert.equal(findTemplate('scratch-9').id, 'scratch-9');
    assert.equal(findTemplate('scratch-9'), findTemplate('scratch-9'));
    assert.equal(findTemplate('generated-3').id, 'generated-3');
    assert.equal(findTemplate('nope'), undefined);
});
