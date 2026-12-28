/**
 * Browser storage for the showcase. A real application keeps workflows and runs on its server;
 * the showcase keeps them in this browser only, and works (without history) when storage is blocked.
 */
const PREFIX = 'wf-showcase:';
const MAX_RUNS = 50;
const memory = {};
function read(key) {
    try {
        return window.localStorage.getItem(PREFIX + key);
    }
    catch (e) {
        return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
    }
}
function write(key, value) {
    try {
        window.localStorage.setItem(PREFIX + key, value);
    }
    catch (e) {
        memory[key] = value;
    }
}
export function loadRuns() {
    try {
        const raw = read('runs');
        return raw ? JSON.parse(raw) : [];
    }
    catch (e) {
        return [];
    }
}
export function saveRun(run) {
    write('runs', JSON.stringify([run].concat(loadRuns()).slice(0, MAX_RUNS)));
}
/** The user's saved copy of a workflow, or null. Secrets are removed before it is saved. */
export function loadWorkflow(id) {
    return read('workflow:' + id) || null;
}
export function saveWorkflow(id, json) {
    write('workflow:' + id, json);
}
export function clearSavedWorkflow(id) {
    try {
        window.localStorage.removeItem(PREFIX + 'workflow:' + id);
    }
    catch (e) {
        // Storage can be unavailable; clear the in-memory fallback either way.
    }
    finally {
        delete memory['workflow:' + id];
    }
}
const drafts = {};
export function loadDraft(id) {
    return drafts[id];
}
export function saveDraft(id, draft) {
    drafts[id] = draft;
}
export function clearDraft(id) {
    delete drafts[id];
}
export function clearAll() {
    Object.keys(drafts).forEach((id) => { delete drafts[id]; });
    try {
        Object.keys(window.localStorage).filter((k) => k.indexOf(PREFIX) === 0).forEach((k) => window.localStorage.removeItem(k));
    }
    catch (e) {
        Object.keys(memory).forEach((k) => { delete memory[k]; });
    }
}
/** Workflows AI Assist generated. Each generation gets its own id, so each one has its own card on the home page. */
export const isGeneratedId = (id) => id === 'generated' || id.indexOf('generated-') === 0;
export function newGeneratedId() {
    return 'generated-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
/** What each generated workflow looked like when generated; "Reset Workflow" returns to it. */
const generatedOriginals = {};
export function getGeneratedOriginal(id) {
    return generatedOriginals[id] || '';
}
export function setGeneratedOriginal(id, json) {
    generatedOriginals[id] = json;
}
export function removeGeneratedWorkflow(id) {
    clearSavedWorkflow(id);
    clearDraft(id);
    delete generatedOriginals[id];
}
/** Ids of the generated workflows that have unsaved edits in this session or a saved copy, oldest first. */
export function listGeneratedIds() {
    const ids = Object.keys(drafts).filter(isGeneratedId);
    try {
        Object.keys(window.localStorage).forEach((k) => {
            const key = k.indexOf(PREFIX + 'workflow:') === 0 ? k.slice((PREFIX + 'workflow:').length) : '';
            if (key && isGeneratedId(key) && ids.indexOf(key) < 0) {
                ids.push(key);
            }
        });
    }
    catch (e) {
        Object.keys(memory).forEach((k) => {
            const key = k.indexOf('workflow:') === 0 ? k.slice('workflow:'.length) : '';
            if (key && isGeneratedId(key) && ids.indexOf(key) < 0) {
                ids.push(key);
            }
        });
    }
    return ids.sort();
}
export const isScratchId = (id) => id.indexOf('scratch-') === 0;
export function newScratchId() {
    return 'scratch-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
export function loadProjects() {
    try {
        const raw = read('projects');
        return raw ? JSON.parse(raw) : [];
    }
    catch (e) {
        return [];
    }
}
/** True when another saved project already uses this name (case-insensitive). */
export function projectNameTaken(name, exceptId) {
    const n = name.trim().toLowerCase();
    return loadProjects().some((p) => p.id !== exceptId && p.name.trim().toLowerCase() === n);
}
export function saveProject(id, name) {
    const entry = { id, name, savedAt: new Date().toISOString() };
    const all = loadProjects();
    const known = all.some((p) => p.id === id);
    write('projects', JSON.stringify(known ? all.map((p) => (p.id === id ? entry : p)) : all.concat([entry])));
}
export function removeProject(id) {
    write('projects', JSON.stringify(loadProjects().filter((p) => p.id !== id)));
    clearSavedWorkflow(id);
    clearDraft(id);
}
