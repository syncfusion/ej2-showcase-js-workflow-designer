import { SAMPLE_CONFIG } from './sample-config.js';
import { saveRun } from './store.js';
import { prettyJson } from './secrets.js';
/** Sends one prompt to the AI service (the same endpoint as AI Assist). Resolves null when none is configured. */
export function askAi(systemPrompt, prompt) {
    if (!SAMPLE_CONFIG.aiAssistUrl) {
        return Promise.resolve(null);
    }
    return fetch(SAMPLE_CONFIG.aiAssistUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt: systemPrompt, prompt: prompt, outputFormat: 'Text' })
    }).then((response) => response.ok ? response.json() : null)
        .then((body) => body ? String(body.text || body.content || '') || null : null)
        .catch(() => null);
}
/**
 * Records every run of the designer for Monitor, from the public execution events. It uses addEventListener,
 * so it does not replace any handler the application assigns to the same events.
 * Step output is stored as formatted JSON with secret-looking properties redacted.
 */
export class RunRecorder {
    constructor(designer, context) {
        this.context = context;
        this.current = null;
        this.stepStart = {};
        designer.addEventListener('executionStarted', () => this.start());
        designer.addEventListener('executionStepStarted', (args) => { this.stepStart[String(args.step.id)] = Date.now(); });
        designer.addEventListener('executionStepCompleted', (args) => this.completed(args));
        designer.addEventListener('executionStepFailed', (args) => this.failed(args));
        designer.addEventListener('executionCompleted', (args) => this.finish(args.result));
    }
    start() {
        this.current = {
            id: 'RUN-' + Date.now().toString(36).toUpperCase(), workflowId: this.context.workflowId(), workflowName: this.context.workflowName(),
            startedAt: new Date().toISOString(), status: 'Running', steps: []
        };
    }
    elapsed(step) {
        return Math.max(0, Date.now() - (this.stepStart[String(step.id)] || Date.now()));
    }
    completed(args) {
        if (!this.current) {
            return;
        }
        const step = { id: String(args.step.id), name: args.step.label, stepType: String(args.step.stepType) };
        const output = prettyJson(args.response);
        if (!this.current.trigger && /Trigger$/.test(step.stepType)) {
            this.current.trigger = { stepId: step.id, name: step.name || step.id, stepType: step.stepType, input: output };
        }
        this.current.steps.push({ id: step.id, name: step.name || step.id, stepType: step.stepType, status: 'completed', output: output, error: '', ms: this.elapsed(step) });
    }
    failed(args) {
        const message = this.context.describeError(args.step, args.error);
        this.context.onStepFailed(args.step, message);
        if (this.current) {
            const step = { id: String(args.step.id), name: args.step.label, stepType: String(args.step.stepType) };
            this.current.steps.push({ id: step.id, name: step.name || step.id, stepType: step.stepType, status: 'failed', output: '',
                error: (args.error.code ? args.error.code + ': ' : '') + message, ms: this.elapsed(step) });
        }
    }
    finish(result) {
        if (!this.current) {
            return;
        }
        const run = this.current;
        this.current = null;
        run.status = result.status;
        run.finishedAt = new Date().toISOString();
        run.durationMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
        if (result.error) {
            run.error = { code: String(result.error.code || ''), message: this.context.describeError({ id: String(result.error.stepId || ''), stepType: 'Custom' }, result.error), stepId: result.error.stepId };
        }
        saveRun(run);
        this.context.onSaved(run);
    }
}
