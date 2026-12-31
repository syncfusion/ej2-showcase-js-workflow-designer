import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => { installDom(); });

const TOKEN = 'ghp_SUPERSECRET123';

test('diagnose: returns null unless the run failed', async () => {
    const { diagnose } = await import('../src/services/diagnose.js');
    assert.equal(diagnose({ status: 'Completed' }, { workflowSteps: [] }), null);
});

test('diagnose: a 503 on a step without retries suggests a retry fix that does not mutate the definition', async () => {
    const { diagnose } = await import('../src/services/diagnose.js');
    const def = { workflowSteps: [{ id: 'api', label: 'Call API' }] };
    const run = { status: 'Failed', error: { stepId: 'api', code: 'API_HTTP_503', message: 'down' } };
    const d = diagnose(run, def);
    assert.ok(d.fix);
    const fixed = d.fix.apply(def);
    assert.equal(fixed.workflowSteps[0].errorHandling.retryPolicy.maxAttempts, 3);
    assert.equal(def.workflowSteps[0].errorHandling, undefined);
});

test('diagnose: 4xx, NO_HANDLER, REQUEST_CANCELLED and unknown codes explain without a fix', async () => {
    const { diagnose } = await import('../src/services/diagnose.js');
    const def = { workflowSteps: [{ id: 'a', label: 'A' }] };
    const of = (code) => diagnose({ status: 'Failed', error: { stepId: 'a', code: code, message: 'm' } }, def);
    assert.ok(of('API_HTTP_404').whatHappened.indexOf('404') >= 0);
    assert.equal(of('API_HTTP_404').fix, undefined);
    assert.ok(/nothing to run/.test(of('NO_HANDLER').title));
    assert.ok(/blocked/.test(of('REQUEST_CANCELLED').title));
    assert.ok(/failed/.test(of('OTHER').title));
});

test('notify: handleNotify completes with a simulated result and raises a toast', async () => {
    const f = await import('../src/services/feedback.js');
    const { handleNotify } = await import('../src/services/notify.js');
    const toasts = [];
    f.registerToast((kind, title, content) => toasts.push({ kind, title, content }));
    let result = null;
    handleNotify({ notification: { channel: 'Email', to: 'a@b.c', subject: 'Hi', message: 'm' }, complete: (r) => { result = r; } });
    assert.equal(result.simulated, true);
    assert.equal(result.notificationType, 'Gmail');
    assert.equal(result.recipient, 'a@b.c');
    assert.equal(toasts[0].title, 'Hi');
    assert.ok(toasts[0].content.indexOf('a@b.c') >= 0);
});

test('ai-answer: JSON is found in plain text, fences and wrapped text; fields are found at any depth', async () => {
    const { jsonObjectFrom, aiFieldsFrom, present } = await import('../src/templates/ai-answer.js');
    assert.deepEqual(jsonObjectFrom('{"a":1}'), { a: 1 });
    assert.deepEqual(jsonObjectFrom('```json\n{"a":1}\n```'), { a: 1 });
    assert.deepEqual(jsonObjectFrom('Sure! {"a":1} done'), { a: 1 });
    assert.equal(jsonObjectFrom('no json'), null);
    assert.deepEqual(aiFieldsFrom({ response: '{"severity":"High"}' }, 'severity'), { severity: 'High' });
    assert.deepEqual(aiFieldsFrom({ severity: 'Low' }, 'severity'), { severity: 'Low' });
    assert.equal(aiFieldsFrom({ other: 1 }, 'severity'), null);
    assert.equal(aiFieldsFrom(42, 'severity'), null);
    assert.ok(present('x') && !present(' ') && !present(null));
});

test('incident: a missing token or a bad repository fails the step before any request', async () => {
    const { incidentTemplate } = await import('../src/templates/incident/incident.js');
    const handler = incidentTemplate.handlers.customStepRequested;
    let called = 0;
    globalThis.fetch = () => { called++; return Promise.reject(new Error('no')); };
    const run = (props) => { let err = null; handler({ step: { customStepId: 'github-incident', props: props }, fail: (e) => { err = e; }, complete: () => {} }); return err; };
    assert.ok(/token/.test(run({ token: '' }).message));
    assert.ok(/owner\/repository/.test(run({ token: TOKEN, target: 'bad target' }).message));
    assert.ok(/no action/.test((() => { let e; handler({ step: { customStepId: 'x' }, fail: (x) => { e = x; } }); return e; })().message));
    assert.equal(called, 0);
});

test('incident: the token is sent only in the Authorization header and is redacted from errors and results', async () => {
    const { incidentTemplate } = await import('../src/templates/incident/incident.js');
    const handler = incidentTemplate.handlers.customStepRequested;
    const analysis = { severity: 'High', executiveSummary: 's', githubLabels: 'bug', immediateActions: 'a;b', ownerTeam: 'core', affectedComponent: 'x' };
    const stepResults = [{ id: 'analyse', response: { response: JSON.stringify(analysis) } }, { id: 'source', response: { body: { title: 'T', html_url: 'https://x/1' } } }];
    let request = null;
    globalThis.fetch = (url, init) => { request = { url, init }; return Promise.resolve({ ok: true, status: 201, json: () => Promise.resolve({ number: 7, html_url: 'https://g/7' }) }); };
    const outcome = await new Promise((resolve) => handler({
        step: { customStepId: 'github-incident', props: { token: TOKEN, target: 'o/r' } }, stepResults, signal: undefined,
        complete: (r) => resolve({ ok: r }), fail: (e) => resolve({ err: e })
    }));
    assert.equal(request.url, 'https://api.github.com/repos/o/r/issues');
    assert.equal(request.init.headers.Authorization, 'Bearer ' + TOKEN);
    assert.equal(request.init.body.indexOf(TOKEN), -1);
    assert.equal(outcome.ok.number, 7);
    assert.equal(JSON.stringify(outcome.ok).indexOf(TOKEN), -1);

    globalThis.fetch = () => Promise.reject(new Error('boom ' + TOKEN));
    const failed = await new Promise((resolve) => handler({
        step: { customStepId: 'github-incident', props: { token: TOKEN, target: 'o/r' } }, stepResults,
        complete: () => resolve({}), fail: (e) => resolve({ err: e })
    }));
    assert.equal(failed.err.message.indexOf(TOKEN), -1);
    assert.ok(failed.err.message.indexOf('[REDACTED]') >= 0);
});

test('incident: the saved workflow never carries the token', async () => {
    const { incidentTemplate } = await import('../src/templates/incident/incident.js');
    const { stripSensitiveFields } = await import('../src/services/secrets.js');
    const def = incidentTemplate.workflow();
    def.workflowSteps.filter((s) => s.customStepId === 'github-incident').forEach((s) => { s.props.token = TOKEN; });
    const clean = JSON.stringify(stripSensitiveFields(def, incidentTemplate.sensitiveFields));
    assert.equal(clean.indexOf(TOKEN), -1);
});

test('recorder: a run is recorded with its steps, trigger and redacted output; a failed run keeps its error', async () => {
    const { RunRecorder } = await import('../src/services/recorder.js');
    const { loadRuns } = await import('../src/services/store.js');
    const handlers = {};
    const designer = { addEventListener: (name, fn) => { handlers[name] = fn; } };
    const failures = [];
    new RunRecorder(designer, {
        workflowId: () => 'wf', workflowName: () => 'WF', describeError: (s, e) => String(e.message),
        onStepFailed: (s, m) => failures.push(m), onSaved: () => {}
    });
    handlers.executionStarted();
    handlers.executionStepStarted({ step: { id: 't' } });
    handlers.executionStepCompleted({ step: { id: 't', label: 'Trigger', stepType: 'ManualTrigger' }, response: { token: 'abc123', n: 1 } });
    handlers.executionStepFailed({ step: { id: 'x', label: 'X', stepType: 'ApiRequest' }, error: { code: 'API_HTTP_500', message: 'bad' } });
    handlers.executionCompleted({ result: { status: 'Failed', error: { code: 'API_HTTP_500', message: 'bad', stepId: 'x' } } });
    const run = loadRuns()[0];
    assert.equal(run.workflowId, 'wf');
    assert.equal(run.status, 'Failed');
    assert.equal(run.steps.length, 2);
    assert.equal(run.trigger.name, 'Trigger');
    assert.equal(JSON.stringify(run).indexOf('abc123'), -1);
    assert.equal(run.error.stepId, 'x');
    assert.deepEqual(failures, ['bad']);
});

test('askAi: resolves null when no AI service is configured', async () => {
    const { askAi } = await import('../src/services/recorder.js');
    const { SAMPLE_CONFIG } = await import('../src/services/sample-config.js');
    const saved = SAMPLE_CONFIG.aiAssistUrl;
    SAMPLE_CONFIG.aiAssistUrl = '';
    assert.equal(await askAi('s', 'p'), null);
    SAMPLE_CONFIG.aiAssistUrl = 'https://ai.test/x';
    globalThis.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ text: 'hello' }) });
    assert.equal(await askAi('s', 'p'), 'hello');
    globalThis.fetch = () => Promise.reject(new Error('x'));
    assert.equal(await askAi('s', 'p'), null);
    SAMPLE_CONFIG.aiAssistUrl = saved;
});

test('security: no source file assigns HTML strings with innerHTML', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
    const offenders = walk(new URL('../src', import.meta.url).pathname).filter((f) => /\.js$/.test(f) && /\.(innerHTML|outerHTML)\s*=/.test(readFileSync(f, 'utf8')));
    assert.deepEqual(offenders, []);
});

test('store: malformed stored data is ignored', async () => {
    window.localStorage.setItem('wf-showcase:runs', '{not json');
    const s = await import('../src/services/store.js');
    assert.deepEqual(s.loadRuns(), []);
});

test('monitor: empty state, and a failed run is listed in the accordion', async () => {
    const { createMonitor, formatDuration } = await import('../src/components/monitor.js');
    const { saveRun } = await import('../src/services/store.js');
    assert.equal(formatDuration(250), '250 ms');
    assert.equal(formatDuration(1500), '1.5 s');
    const empty = createMonitor('');
    assert.ok(empty.element.textContent.indexOf('No runs yet') >= 0);
    empty.dispose();
    saveRun({ id: 'RUN-1', workflowId: 'inventory', workflowName: 'Inventory', startedAt: new Date().toISOString(), status: 'Completed', durationMs: 10, steps: [] });
    const m = createMonitor('RUN-1');
    assert.ok(m.element.textContent.indexOf('RUN-1') >= 0);
    assert.ok(m.element.querySelector('.stats'));
    m.dispose();
});
