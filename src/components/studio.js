import { WorkflowDesigner } from '@syncfusion/ej2-workflow-designer';
import { h } from '../dom.js';
import { button, destroyControls } from './controls.js';
import { SAMPLE_CONFIG, AI_SERVER_URL } from '../services/sample-config.js';
import { findTemplate, TEMPLATES } from '../templates/index.js';
import { RunRecorder } from '../services/recorder.js';
import {
    loadWorkflow, saveWorkflow, clearSavedWorkflow, loadDraft, saveDraft, clearDraft, getGeneratedOriginal, setGeneratedOriginal, isGeneratedId, newGeneratedId,
    isScratchId, projectNameTaken, saveProject
} from '../services/store.js';
import { stripSensitiveFields } from '../services/secrets.js';
import { looksUnreachable, unreachableMessage } from '../services/backend.js';
import { notify, confirmDialog } from '../services/feedback.js';
import { connectWebhook } from '../services/webhook.js';
import { AiAssistOverlay } from '../services/ai-overlay.js';
import { navigate } from '../router.js';

const PROMPT_SUGGESTIONS = [
    'When a support ticket arrives, pick the best available engineer with AI and email the customer',
    'Check an order against live stock, then confirm it or tell the customer what is missing',
    'Triage a GitHub issue with AI, file an incident and notify engineering'
];

/** Workflows saved before the AI server was configured have AI steps without a server URL; fill it in when they open. */
const withAiServer = (json) => {
    try {
        const definition = JSON.parse(json);
        (definition.workflowSteps || []).forEach((step) => {
            if (step.stepType === 'AI') {
                step.props = step.props || {};
                if (!String(step.props.serverUrl || '').trim()) { step.props.serverUrl = AI_SERVER_URL; }
            }
        });
        return JSON.stringify(definition);
    } catch (e) {
        return json;
    }
};

const originalOf = (template) => (isGeneratedId(template.id) ? getGeneratedOriginal(template.id) : JSON.stringify(template.workflow()));

/**
 * One Workflow Designer exists at a time; `dispose` destroys it (with its AI Assist panel, overlay and listeners) before the next view is built.
 * - Home (`templateId` null): a designer with a hidden surface, only so its built-in AI Assist button and panel can be used.
 * - A template: its own designer, with AI Assist disabled.
 * - Create from scratch, or a workflow AI Assist generated: a designer with AI Assist enabled.
 */
export function createStudio(templateId) {
    const template = templateId ? findTemplate(templateId) || null : null;
    const ai = template ? !!template.aiAssist : true;
    let session = null;
    let selectedStepId = '';
    let designer = null;
    let overlay = null;
    let disposed = false;
    let connection = template && template.webhook ? 'connecting' : 'none';
    const openDialogs = [];
    const actionButtons = [];
    let stopWebhook = null;

    const designerHost = h('div');
    const element = h('section', { id: 'studio', class: 'studio', 'aria-label': 'Workflow designer' });
    const surface = h('div', { id: 'designer' }, h('div', { class: 'designer-surface' }, designerHost));

    const refresh = (id) => { if (template && template.stepTemplate && designer && !disposed && !designer.isDestroyed) { designer.refreshStepTemplate(id); } };
    const syncActions = () => {
        const waiting = connection !== 'none' && connection !== 'connected';
        actionButtons.forEach((entry) => {
            if (entry.action.needsConnection) {
                entry.instance.disabled = waiting;
                entry.element.title = waiting ? 'Waiting for the server connection' : '';
            }
        });
    };

    /** AI Assist built a workflow on the home page: open it in its own designer, with the gallery hidden. */
    const onAiGenerated = (workflow) => {
        if (template) {
            return; // AI Assist changed the workflow that is already open
        }
        let exported = designer ? designer.saveWorkflow() : '';
        if (!exported || !JSON.parse(exported).workflowSteps.length) {
            exported = JSON.stringify(workflow);
        }
        // Every generation is a new workflow with its own id, so it gets its own card instead of replacing an earlier one.
        const id = newGeneratedId();
        setGeneratedOriginal(id, exported);
        saveDraft(id, { json: exported, baseline: exported });
        navigate('/build/' + id);
    };

    const handlers = (template && template.handlers) || {};
    const options = {
        width: '100%',
        height: '100%',
        executionSettings: { stepDelay: template ? template.stepDelay : 350, aiConnectionMode: 'Server' },
        propertyPanelSettings: { openOnStepSelection: false },
        aiAssistSettings: { enabled: ai, server: { url: SAMPLE_CONFIG.aiAssistUrl }, promptSuggestions: PROMPT_SUGGESTIONS },
        selectionChanged: (args) => {
            const previous = selectedStepId;
            const item = args.selectedItem;
            selectedStepId = item && item.stepType ? String(item.id) : '';
            [previous, selectedStepId].filter((id, i, all) => id && all.indexOf(id) === i).forEach(refresh);
        },
        beforeStepExecute: (args) => {
            if (template && template.guardStep) { template.guardStep(args); }
        },
        executionCompleted: (args) => {
            const error = args.result.error;
            if (designer && error && error.type === 'Validation') {
                const messages = designer.validateWorkflow().messages.filter((m) => m.severity === 'Error').slice(0, 3).map((m) => m.message);
                notify('warning', 'Fix these before running', messages.join(' ') || error.message);
            }
        },
        aiAssistCompleted: (args) => onAiGenerated(args.workflow),
        beforeRequestSend: handlers.beforeRequestSend,
        customStepRequested: handlers.customStepRequested,
        notificationRequested: handlers.notificationRequested,
        created: () => { onCreated(); }
    };
    // Only templates customise the step collection. Home, Create from scratch and generated workflows keep the designer's
    // defaults, so AI Assist sees the full step catalogue (including every trigger) exactly as in the stock sample.
    if (template && TEMPLATES.indexOf(template) >= 0) {
        options.stepPaletteSettings = { customSteps: template.customSteps, visible: true, outputSteps: ['End'] };
    } else if (template && template.customSteps.length) {
        options.stepPaletteSettings = { customSteps: template.customSteps };
    }
    // Only templates with their own step cards set a template; with none set the designer draws its default step card.
    if (template && template.getStepDefaults) { options.getStepDefaults = template.getStepDefaults; }
    if (template && template.stepTemplate) { options.stepTemplate = template.stepTemplate((id) => id === selectedStepId); }

    async function onCreated() {
        if (disposed || !designer) { return; }
        const d = designer;
        new RunRecorder(d, {
            workflowId: () => (template ? template.id : 'generated'),
            workflowName: () => {
                try { return String(JSON.parse(d.saveWorkflow()).name || 'Workflow'); } catch (e) { return 'Workflow'; }
            },
            describeError: (step, error) => {
                const message = String(error.message || '');
                return template && template.usesBackend && looksUnreachable(message) ? unreachableMessage() : message;
            },
            onStepFailed: (step, message) => notify('error', 'Step failed: ' + (step.label || step.id), message),
            onSaved: () => undefined
        });
        if (!template) {
            addOverlay(d);
            return;
        }
        const draft = loadDraft(template.id);
        const saved = loadWorkflow(template.id);
        if (isGeneratedId(template.id) && !getGeneratedOriginal(template.id)) {
            setGeneratedOriginal(template.id, (draft && draft.baseline) || saved || '');
        }
        let baseline = draft ? draft.baseline : undefined;
        try {
            await d.loadWorkflow(withAiServer(draft ? draft.json : (saved || originalOf(template))));
        } catch (error) {
            clearSavedWorkflow(template.id);
            clearDraft(template.id);
            baseline = undefined;
            notify('warning', 'Opened the original', 'Your saved copy could not be loaded, so the original workflow was opened.');
            await d.loadWorkflow(originalOf(template));
        }
        if (disposed) { return; }
        session = { template: template, baseline: baseline !== undefined ? baseline : d.saveWorkflow() };
        // The bar is added after the workflow is loaded, as in the React sample, so the diagram is fitted to the full-height area.
        element.insertBefore(bar, surface);
        buildActionBar();
        addOverlay(d);
    }

    function addOverlay(d) {
        if (ai && !overlay) {
            const background = [document.querySelector('.app-header'), document.querySelector('.app-main'), document.querySelector('.actionbar')].filter((n) => !!n);
            overlay = new AiAssistOverlay(d.element, element, background);
        }
    }

    /* ---------------------------------------------------------------- action bar */

    const saveChanges = () => {
        if (!session || !designer) { return; }
        const s = session;
        const json = designer.saveWorkflow();
        // The built-in name editor's value is part of the export, so a rename is saved with everything else.
        if (isScratchId(s.template.id)) {
            const name = String(JSON.parse(json).name || '').trim() || 'My workflow';
            if (projectNameTaken(name, s.template.id)) {
                notify('error', 'Project name already exists', 'A project named “' + name + '” already exists. Rename this workflow to a unique name and save again.');
                return;
            }
            saveProject(s.template.id, name);
        }
        const clean = stripSensitiveFields(JSON.parse(json), s.template.sensitiveFields);
        saveWorkflow(s.template.id, JSON.stringify(clean));
        clearDraft(s.template.id);
        s.baseline = json;
        const hasSecrets = Object.keys(s.template.sensitiveFields).length > 0;
        notify('success', 'Changes saved', 'Your changes are saved in this browser.' + (hasSecrets ? ' Tokens and API keys are not saved.' : ' API keys are not saved.'));
    };

    const resetWorkflow = async () => {
        if (!session || !designer) { return; }
        const s = session;
        const d = designer;
        const modified = d.saveWorkflow() !== s.baseline || !!loadWorkflow(s.template.id);
        if (modified) {
            const confirmed = await confirmDialog('Reset workflow', 'Reset this workflow to its original version? Your unsaved and saved changes will be discarded.', 'Reset workflow');
            if (!confirmed || disposed) { return; }
        }
        d.stopWorkflow();
        clearSavedWorkflow(s.template.id);
        clearDraft(s.template.id);
        selectedStepId = '';
        await d.loadWorkflow(originalOf(s.template));
        s.baseline = d.saveWorkflow();
        notify('info', 'Workflow reset', 'The workflow is back to its original version.');
    };

    let bar = null;
    /** The bar's workflow actions appear once the workflow is open, as in the React sample (`ready`). */
    function buildActionBar() {
        if (!template || !bar) { return; }
        const groups = [];
        if (template.actions && template.actions.length) {
            const group = h('div', { class: 'action-group', role: 'group', 'aria-label': 'Sample data' });
            template.actions.forEach((action) => {
                const el = button(action.label, { isPrimary: !!action.primary }, () => {
                    if (action.open) {
                        const dialog = action.open();
                        if (dialog) { openDialogs.push(dialog); }
                    } else if (action.run) {
                        action.run();
                    }
                });
                group.appendChild(el);
                actionButtons.push({ action: action, element: el, instance: el.ej2_instances[0] });
            });
            groups.push(group, h('span', { class: 'action-divider', 'aria-hidden': 'true' }));
        }
        const workflowGroup = h('div', { class: 'action-group', role: 'group', 'aria-label': 'Workflow' }, button('Save Changes', {}, saveChanges));
        if (!(template.id === 'scratch' || template.id.indexOf('scratch-') === 0)) {
            workflowGroup.appendChild(button('Reset Workflow', { cssClass: 'e-flat' }, () => { resetWorkflow(); }));
        }
        groups.push(workflowGroup);
        groups.forEach((g) => bar.appendChild(g));
        syncActions();
    }

    if (template) {
        bar = h('div', { id: 'actionbar', class: 'actionbar', role: 'toolbar', 'aria-label': 'Workflow actions' },
            button('Template gallery', { iconCss: 'e-icons e-chevron-left', cssClass: 'e-flat' }, () => navigate('/')),
            h('span', { class: 'spacer' }));
        bar.firstChild.title = 'Back to the template gallery';
    }
    element.appendChild(surface);

    const onBeforeUnload = (e) => {
        if (session && designer && designer.saveWorkflow() !== session.baseline) { e.preventDefault(); }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return {
        element: element,
        /** Called once the element is in the page: the designer and the webhook need the document. */
        mount: () => {
            designer = new WorkflowDesigner(options);
            designer.appendTo(designerHost);
            if (template && template.webhook) {
                stopWebhook = connectWebhook(template.webhook, () => designer, (status) => { connection = status; syncActions(); });
            }
        },
        /** Remembers unsaved edits in memory when the view is left, then destroys everything the view created. */
        dispose: () => {
            disposed = true;
            window.removeEventListener('beforeunload', onBeforeUnload);
            if (stopWebhook) { stopWebhook(); }
            if (overlay) { overlay.dispose(); overlay = null; }
            if (session && designer) {
                try {
                    designer.stopWorkflow(); // a run never keeps going in the background
                    const json = designer.saveWorkflow();
                    if (isGeneratedId(session.template.id) || json !== session.baseline) {
                        saveDraft(session.template.id, { json: json, baseline: session.baseline });
                    } else {
                        clearDraft(session.template.id);
                    }
                } catch (e) { /* the designer is already gone */ }
            }
            session = null;
            openDialogs.forEach((d) => { try { d.close(); } catch (e) { /* already closed */ } });
            if (designer && !designer.isDestroyed) { designer.destroy(); }
            designer = null;
            destroyControls(element);
        }
    };
}
