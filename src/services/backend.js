import { SAMPLE_CONFIG } from './sample-config.js';
/** The backend's base address, from the one place it is configured (src/services/sample-config.ts). */
export function backendBase() {
    return SAMPLE_CONFIG.backendBaseUrl.replace(/\/+$/, '');
}
export function backendUrl(path) {
    return backendBase() + (path.charAt(0) === '/' ? path : '/' + path);
}
export class BackendError extends Error {
    constructor(message, status, unreachable = false) {
        super(message);
        this.status = status;
        this.unreachable = unreachable;
        this.name = 'BackendError';
    }
}
export function unreachableMessage() {
    return 'Cannot reach the server at ' + backendBase() + '. Check your connection and try again.';
}
/** True when an error message looks like the browser could not reach the server at all. */
export function looksUnreachable(message) {
    return /failed to fetch|networkerror|network request failed|load failed|err_connection/i.test(message);
}
/**
 * fetch to the backend with a time limit, so a backend that is down never leaves a run waiting. Network failures
 * and timeouts become BackendErrors with a message that says what to do.
 */
export async function backendFetch(path, init = {}, timeoutMs = 10000) {
    const controller = new AbortController();
    const outer = init.signal;
    if (outer) {
        if (outer.aborted) {
            controller.abort();
        }
        else {
            outer.addEventListener('abort', () => controller.abort(), { once: true });
        }
    }
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
        return await fetch(backendUrl(path), Object.assign({}, init, { signal: controller.signal }));
    }
    catch (error) {
        if (outer && outer.aborted) {
            throw error; // the run was stopped
        }
        throw new BackendError(timedOut ? 'The backend at ' + backendBase() + ' did not answer within ' + Math.round(timeoutMs / 1000) + ' seconds.' : unreachableMessage(), undefined, true);
    }
    finally {
        window.clearTimeout(timer);
    }
}
/** Calls the backend and returns its JSON. A non-success status becomes a BackendError carrying the API's own message. */
export async function backendJson(path, init = {}, timeoutMs) {
    const response = await backendFetch(path, init, timeoutMs);
    const text = await response.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    }
    catch (e) { /* plain text */ }
    if (!response.ok) {
        throw new BackendError((data && data.message) || text || 'The backend answered HTTP ' + response.status + '.', response.status);
    }
    return data;
}
