import * as signalR from '@microsoft/signalr';
import { backendUrl } from './backend.js';
import { notify } from './feedback.js';

/** A connection that takes longer than this gets a "looking for the server" message; a quick one shows nothing. */
const SLOW_AFTER_MS = 1500;
/** Failed attempts before the server is reported as unavailable (attempts keep going in the background). */
const REPORT_AFTER_ATTEMPTS = 3;
/** How long to wait for the server's webhook before the page starts the run itself. */
const FALLBACK_AFTER_MS = 2500;

let active = null;

/** The REST responses use PascalCase names (`TicketId`); the webhook message uses camelCase (`ticketId`). */
export function camelCaseKeys(value) {
    const result = {};
    Object.keys(value).forEach((key) => { result[key.charAt(0).toLowerCase() + key.slice(1)] = value[key]; });
    return result;
}

/**
 * Call after the server accepted a ticket or an order. The server raises the webhook to the SignalR clients connected to
 * the same server instance; behind a load balancer the one that took the request may not be the one this page is connected
 * to, and the webhook never arrives. If it has not arrived shortly, the run is started here with the same message.
 */
export function expectWebhook(received) {
    const current = active;
    if (!current) {
        return;
    }
    const payload = camelCaseKeys(received);
    const id = String(payload[current.webhook.idKey]);
    current.fallbackTimers.push(window.setTimeout(() => {
        if (active !== current || current.seen[id]) {
            return;
        }
        current.seen[id] = true;
        startRun(current, {
            workflowId: current.webhook.workflowId, triggerId: current.webhook.triggerId, authenticated: true, payload: payload
        }, payload);
    }, FALLBACK_AFTER_MS));
}

function startRun(current, message, payload) {
    const designer = current.getDesigner();
    notify('info', current.webhook.receivedTitle, 'Workflow started for ' + payload[current.webhook.idKey] + '.');
    if (designer) {
        designer.triggerWebhook(message).catch((error) => {
            notify('error', 'Workflow not started', error && error.code === 'RUN_IN_PROGRESS' ? 'The workflow is still running. Try again in a moment.' : String((error && error.message) || error));
        });
    }
}

/**
 * Joins the template's SignalR workflow room while the designer is open, so a webhook raised by the server starts the run
 * with `triggerWebhook`. `onStatus` receives 'connecting', 'connected' or 'unavailable'. Returns a function that disconnects.
 *
 * - Credentials are off: the API answers CORS with `*`, which browsers reject for credentialed requests.
 * - The first attempt skips negotiation and opens a WebSocket straight away. If that fails, the next attempt negotiates
 *   normally and may fall back to another transport; the two alternate until one connects.
 * - A dropped connection reconnects on its own and rejoins the room; if that gives up, connecting starts over.
 */
export function connectWebhook(webhook, getDesigner, onStatus) {
    const me = { webhook: webhook, getDesigner: getDesigner, seen: {}, fallbackTimers: [] };
    active = me;
    let disposed = false;
    let attempt = 0;
    let retryTimer = 0;
    let slowTimer = 0;
    let slowShown = false;
    let unavailableShown = false;
    let current = null;

    const build = (direct) => {
        const options = direct
            ? { withCredentials: false, skipNegotiation: true, transport: signalR.HttpTransportType.WebSockets }
            : { withCredentials: false };
        return new signalR.HubConnectionBuilder().withUrl(backendUrl('/hubs/workflow'), options).withAutomaticReconnect([0, 1000, 2000, 4000, 8000]).build();
    };
    const markConnected = () => {
        window.clearTimeout(slowTimer);
        attempt = 0;
        unavailableShown = false;
        onStatus('connected');
        if (slowShown) {
            slowShown = false;
            notify('success', 'Server connected', 'You can now run the workflow.');
        }
    };
    const connect = () => {
        if (disposed) {
            return;
        }
        const connection = build(attempt % 2 === 0);
        current = connection;
        connection.on('webhook', (message) => {
            if (active !== me) {
                return;
            }
            const payload = (message.payload || {});
            const id = String(payload[webhook.idKey]);
            if (me.seen[id]) {
                return;
            }
            me.seen[id] = true;
            startRun(me, message, payload);
        });
        connection.onreconnecting(() => { if (!disposed && current === connection) { onStatus('connecting'); } });
        connection.onreconnected(() => {
            connection.invoke('JoinWorkflow', webhook.workflowId).then(() => { if (!disposed && current === connection) { markConnected(); } }).catch(() => connection.stop());
        });
        connection.onclose(() => {
            // Automatic reconnecting gave up (or the join failed): start over.
            if (!disposed && current === connection) {
                onStatus('connecting');
                retryTimer = window.setTimeout(connect, 1000);
            }
        });
        connection.start().then(() => connection.invoke('JoinWorkflow', webhook.workflowId)).then(() => {
            if (disposed || current !== connection) {
                connection.stop();
                return;
            }
            markConnected();
        }).catch(() => {
            connection.stop().catch(() => undefined);
            if (disposed || current !== connection) {
                return;
            }
            attempt++;
            if (attempt >= REPORT_AFTER_ATTEMPTS && !unavailableShown) {
                unavailableShown = true;
                onStatus('unavailable');
                notify('error', 'Server unavailable', 'Could not reach the server. Still trying; the actions turn on once it is connected.');
            }
            retryTimer = window.setTimeout(connect, Math.min(500 * attempt, 3000));
        });
    };

    onStatus('connecting');
    slowTimer = window.setTimeout(() => {
        slowShown = true;
        notify('info', 'Looking for the server', 'Connecting. The actions turn on as soon as the server responds.');
    }, SLOW_AFTER_MS);
    connect();

    return () => {
        disposed = true;
        if (active === me) {
            active = null;
        }
        window.clearTimeout(retryTimer);
        window.clearTimeout(slowTimer);
        me.fallbackTimers.forEach((t) => window.clearTimeout(t));
        const last = current;
        current = null;
        if (last) {
            last.stop().catch(() => undefined);
        }
    };
}
