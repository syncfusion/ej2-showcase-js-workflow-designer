import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';
import * as signalR from '@microsoft/signalr';

const originalBuild = signalR.HubConnectionBuilder.prototype.build;
const realSetTimeout = globalThis.setTimeout;
let connections;
let startResults;
let timers;
let toasts;

/** A fake hub: `start` resolves or rejects as queued in `startResults`; handlers are kept for the test to fire. */
function fakeConnection() {
    const c = {
        handlers: {}, invoked: [], stopped: 0,
        on(name, fn) { c.handlers[name] = fn; },
        onreconnecting(fn) { c.reconnecting = fn; }, onreconnected(fn) { c.reconnected = fn; }, onclose(fn) { c.closed = fn; },
        start() { const ok = startResults.length ? startResults.shift() : true; return ok ? Promise.resolve() : Promise.reject(new Error('down')); },
        invoke(name, arg) { c.invoked.push([name, arg]); return Promise.resolve(); },
        stop() { c.stopped++; return Promise.resolve(); }
    };
    connections.push(c);
    return c;
}

const tick = () => new Promise((resolve) => realSetTimeout(resolve, 0));
const WEBHOOK = { workflowId: 'wf', triggerId: 'trigger', path: '/p', receivedTitle: 'Ticket received', idKey: 'ticketId' };

beforeEach(async () => {
    installDom();
    connections = []; startResults = []; timers = [];
    window.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    window.clearTimeout = (id) => { if (timers[id - 1]) { timers[id - 1].cleared = true; } };
    signalR.HubConnectionBuilder.prototype.build = () => fakeConnection();
    const f = await import('../src/services/feedback.js');
    toasts = [];
    f.registerToast((kind, title) => toasts.push(kind + ':' + title));
});

afterEach(() => { signalR.HubConnectionBuilder.prototype.build = originalBuild; });

test('webhook: connects, joins the workflow room and reports connected', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    const statuses = [];
    const stop = connectWebhook(WEBHOOK, () => null, (s) => statuses.push(s));
    await tick();
    assert.deepEqual(statuses, ['connecting', 'connected']);
    assert.deepEqual(connections[0].invoked[0], ['JoinWorkflow', 'wf']);
    stop();
    assert.equal(connections[0].stopped >= 1, true);
});

test('webhook: a webhook message starts the run once, even if repeated', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    const triggered = [];
    const designer = { triggerWebhook: (m) => { triggered.push(m); return Promise.resolve(); } };
    const stop = connectWebhook(WEBHOOK, () => designer, () => {});
    await tick();
    const message = { workflowId: 'wf', payload: { ticketId: 'T-1' } };
    connections[0].handlers.webhook(message);
    connections[0].handlers.webhook(message);
    assert.equal(triggered.length, 1);
    assert.ok(toasts.indexOf('info:Ticket received') >= 0);
    stop();
});

test('webhook: failed attempts report the server as unavailable after three, then connect and stay quiet', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    startResults.push(false, false, false);
    const statuses = [];
    const stop = connectWebhook(WEBHOOK, () => null, (s) => statuses.push(s));
    for (let i = 0; i < 3; i++) {
        await tick();
        const retry = timers.slice(1).filter((t) => !t.cleared).pop();
        retry.cleared = true;
        retry.fn();
    }
    await tick();
    assert.ok(statuses.indexOf('unavailable') >= 0);
    assert.ok(toasts.indexOf('error:Server unavailable') >= 0);
    assert.equal(statuses[statuses.length - 1], 'connected');
    assert.equal(connections.length, 4);
    stop();
});

test('webhook: the first attempt skips negotiation and the next negotiates', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    const seen = [];
    const original = signalR.HubConnectionBuilder.prototype.withUrl;
    signalR.HubConnectionBuilder.prototype.withUrl = function (url, options) { seen.push(options.skipNegotiation === true); return original.call(this, url, options); };
    startResults.push(false);
    const stop = connectWebhook(WEBHOOK, () => null, () => {});
    await tick();
    timers.filter((t) => !t.cleared && t.ms !== 1500).pop().fn();
    await tick();
    signalR.HubConnectionBuilder.prototype.withUrl = original;
    assert.deepEqual(seen, [true, false]);
    stop();
});

test('webhook: the page starts the run itself when the webhook does not arrive (fallback), only once', async () => {
    const { connectWebhook, expectWebhook } = await import('../src/services/webhook.js');
    const triggered = [];
    const designer = { triggerWebhook: (m) => { triggered.push(m); return Promise.resolve(); } };
    const stop = connectWebhook(WEBHOOK, () => designer, () => {});
    await tick();
    expectWebhook({ TicketId: 'T-9' });
    const fallback = timers.filter((t) => t.ms === 2500)[0];
    fallback.fn();
    fallback.fn();
    assert.equal(triggered.length, 1);
    assert.equal(triggered[0].payload.ticketId, 'T-9');
    assert.equal(triggered[0].triggerId, 'trigger');
    stop();
});

test('webhook: the fallback does nothing when the webhook arrived first', async () => {
    const { connectWebhook, expectWebhook } = await import('../src/services/webhook.js');
    const triggered = [];
    const designer = { triggerWebhook: (m) => { triggered.push(m); return Promise.resolve(); } };
    const stop = connectWebhook(WEBHOOK, () => designer, () => {});
    await tick();
    expectWebhook({ TicketId: 'T-2' });
    connections[0].handlers.webhook({ payload: { ticketId: 'T-2' } });
    timers.filter((t) => t.ms === 2500)[0].fn();
    assert.equal(triggered.length, 1);
    stop();
});

test('webhook: dispose cancels timers and ignores later messages', async () => {
    const { connectWebhook, expectWebhook } = await import('../src/services/webhook.js');
    const triggered = [];
    const designer = { triggerWebhook: (m) => { triggered.push(m); return Promise.resolve(); } };
    const stop = connectWebhook(WEBHOOK, () => designer, () => {});
    await tick();
    expectWebhook({ TicketId: 'T-3' });
    stop();
    assert.ok(timers.filter((t) => t.ms === 2500).every((t) => t.cleared));
    connections[0].handlers.webhook({ payload: { ticketId: 'T-3' } });
    assert.equal(triggered.length, 0);
});

test('webhook: a dropped connection that gives up starts over', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    const statuses = [];
    const stop = connectWebhook(WEBHOOK, () => null, (s) => statuses.push(s));
    await tick();
    connections[0].closed();
    assert.equal(statuses[statuses.length - 1], 'connecting');
    timers.filter((t) => !t.cleared && t.ms === 1000).pop().fn();
    await tick();
    assert.equal(connections.length, 2);
    assert.equal(statuses[statuses.length - 1], 'connected');
    stop();
});

test('webhook: a RUN_IN_PROGRESS error is explained in a toast', async () => {
    const { connectWebhook } = await import('../src/services/webhook.js');
    const designer = { triggerWebhook: () => Promise.reject({ code: 'RUN_IN_PROGRESS' }) };
    const stop = connectWebhook(WEBHOOK, () => designer, () => {});
    await tick();
    connections[0].handlers.webhook({ payload: { ticketId: 'T-4' } });
    await tick();
    assert.ok(toasts.indexOf('error:Workflow not started') >= 0);
    stop();
});
