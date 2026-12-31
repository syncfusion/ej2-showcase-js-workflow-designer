import { Accordion } from '@syncfusion/ej2-navigations';
import { h } from '../dom.js';
import { button, destroyControls } from './controls.js';
import { findTemplate } from '../templates/index.js';
import { askAi } from '../services/recorder.js';
import { diagnose } from '../services/diagnose.js';
import { loadRuns, loadWorkflow, saveWorkflow, clearDraft, isGeneratedId } from '../services/store.js';
import { notify } from '../services/feedback.js';
import { navigate } from '../router.js';

const TYPE_LABELS = {
    ApiRequest: 'API request', AI: 'AI', Notify: 'Notify', Custom: 'Custom', Condition: 'Condition', Switch: 'Switch', Loop: 'Loop', Delay: 'Delay',
    SetVariable: 'Set variable', Filter: 'Filter', Sort: 'Sort', Formatter: 'Formatter', Approve: 'Approval', End: 'End',
    WebhookTrigger: 'Webhook trigger', ManualTrigger: 'Manual trigger', ScheduledTrigger: 'Scheduled trigger', FormInputTrigger: 'Form trigger'
};

export const formatTime = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
export const formatDuration = (ms) => (ms === undefined || ms === null ? '—' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s');

const statusChip = (status) => {
    const tone = status === 'Completed' ? 'ok' : status === 'Failed' ? 'err' : status === 'Running' ? 'info' : 'muted';
    return h('span', { class: 'status-chip status-' + tone }, h('span', { class: 'status-dot', 'aria-hidden': 'true' }), status);
};

const section = (title, error, ...children) => h('section', { class: 'detail-section' + (error ? ' is-error' : '') }, h('h4', null, title), children);

const facts = (pairs) => h('dl', { class: 'facts' }, pairs.map((p) => h('div', { style: { display: 'contents' } }, h('dt', null, p[0]), h('dd', null, p[1]))));

const json = (text) => h('pre', { class: 'json' }, text || 'No output');

function errorDetails(run, aiNote) {
    const error = run.error;
    const failedStep = (run.steps || []).filter((st) => st.id === error.stepId)[0];
    const template = findTemplate(run.workflowId);
    const real = template && !isGeneratedId(template.id) && template.id.indexOf('scratch-') !== 0 ? template : null;
    const saved = real ? loadWorkflow(real.id) : null;
    const definition = real ? (saved ? JSON.parse(saved) : real.workflow()) : null;
    const diagnosis = real && definition ? diagnose(run, definition) : null;
    const fix = diagnosis && diagnosis.fix;
    let suggest = null;
    if (real && definition && fix) {
        const apply = button('Apply fix', { isPrimary: true }, () => {
            saveWorkflow(real.id, JSON.stringify(fix.apply(definition)));
            clearDraft(real.id);
            apply.disabled = true;
            notify('success', 'Fix saved', 'The fix is saved to this workflow. Open it and run again.');
        });
        suggest = h('div', { class: 'suggest' },
            h('strong', null, 'Suggested fix'),
            h('ul', null, fix.description.map((line) => h('li', null, line))),
            h('div', { class: 'row-actions' }, apply, button('Open the workflow', {}, () => navigate('/build/' + real.id))));
    }
    return section('Error details', true,
        facts([['Code', error.code || '—'], ['Step', failedStep ? failedStep.name : (error.stepId || '—')], ['Message', error.message]]),
        suggest,
        aiNote ? h('p', { class: 'ai-note' }, aiNote) : null);
}

function runDetails(run, aiNoteHost) {
    const steps = run.steps || [];
    const details = h('div', { class: 'run-detail' },
        section('Execution summary', false, facts([
            ['Run', run.id], ['Workflow', run.workflowName], ['Status', statusChip(run.status)],
            ['Started', formatTime(run.startedAt)], ['Completed', formatTime(run.finishedAt)], ['Duration', formatDuration(run.durationMs)],
            ['Steps run', String(steps.length)]
        ])),
        section('Trigger', false, run.trigger
            ? [facts([['Step', run.trigger.name], ['Type', TYPE_LABELS[run.trigger.stepType] || run.trigger.stepType]]), json(run.trigger.input)]
            : h('p', { class: 'muted' }, 'No trigger information was recorded.')),
        section('Step results', false, h('div', { class: 'table-wrap' }, h('table', { class: 'step-table' },
            h('thead', null, h('tr', null, ['Step', 'Type', 'Result', 'Time', 'Output'].map((c) => h('th', { scope: 'col' }, c)))),
            h('tbody', null, steps.map((st) => h('tr', null,
                h('td', null, h('strong', null, st.name)),
                h('td', null, TYPE_LABELS[st.stepType] || st.stepType),
                h('td', null, statusChip(st.status === 'completed' ? 'Completed' : 'Failed')),
                h('td', null, formatDuration(st.ms)),
                h('td', null, json(st.error || st.output)))))))));
    if (run.error) {
        details.appendChild(aiNoteHost(run));
    }
    return details;
}

const runHeader = (run) => h('div', { class: 'run-row' },
    h('span', { class: 'run-id' }, run.id),
    h('span', { class: 'run-wf', title: run.workflowName }, run.workflowName),
    h('span', { class: 'run-when' }, formatTime(run.startedAt)),
    h('span', { class: 'run-duration' }, formatDuration(run.durationMs)),
    h('span', { class: 'run-status' }, statusChip(run.status)));

/** Monitor: every recorded run, one open at a time. `runId` opens that run. */
export function createMonitor(runId) {
    const runs = loadRuns();
    let active = true;
    let aiNote = null;
    let noteHost = null;
    const firstFailed = runs.filter((r) => r.error)[0];
    const element = h('div', { class: 'section' }, h('h1', { class: 'page-title' }, 'Monitor'));

    if (!runs.length) {
        element.appendChild(h('div', { class: 'empty-state' },
            h('h2', null, 'No runs yet'),
            h('p', null, 'Open a workflow from the gallery and run it to see its executions here.'),
            button('Template gallery', { isPrimary: true }, () => navigate('/'))));
        return { element: element, dispose: () => destroyControls(element) };
    }
    const stat = (label, value, tone) => h('div', { class: 'stat' }, h('span', null, label), h('b', { class: tone }, String(value)));
    element.appendChild(h('div', { class: 'stats' },
        stat('Runs', runs.length, ''),
        stat('Completed', runs.filter((r) => r.status === 'Completed').length, 'tone-ok'),
        stat('Failed or stopped', runs.filter((r) => r.status !== 'Completed').length, 'tone-err')));

    // The details of the error are built when the note arrives or the row is built, whichever is later.
    const renderError = (run) => {
        const note = firstFailed && firstFailed.id === run.id ? aiNote : null;
        const node = errorDetails(run, note);
        if (firstFailed && firstFailed.id === run.id) { noteHost = node; }
        return node;
    };
    const accordionHost = h('div');
    const accordion = new Accordion({
        expandMode: 'Single',
        items: runs.map((run) => ({ expanded: run.id === runId, header: runHeader(run), content: runDetails(run, renderError) }))
    });
    element.appendChild(h('div', { class: 'runs' },
        h('div', { class: 'run-head', 'aria-hidden': 'true' }, ['Run', 'Workflow', 'Started', 'Duration', 'Status'].map((c) => h('span', null, c))),
        h('div', { class: 'runs-accordion' }, accordionHost)));
    accordion.appendTo(accordionHost);

    if (firstFailed) {
        askAi('You explain automation failures to non-technical people in 2 short sentences.', 'Explain this failure: ' + JSON.stringify(firstFailed.error))
            .then((text) => {
                if (!active || !text || !noteHost) { return; }
                aiNote = text;
                noteHost.appendChild(h('p', { class: 'ai-note' }, text));
            });
    }
    return { element: element, dispose: () => { active = false; destroyControls(element); } };
}
