function stepOf(definition, id) {
    return definition.workflowSteps.filter((s) => s.id === id)[0];
}
function withStep(definition, id, change) {
    const copy = JSON.parse(JSON.stringify(definition));
    const step = stepOf(copy, id);
    if (step) {
        change(step);
    }
    return copy;
}
/**
 * Explains why a run failed, from its error code and the failing step's settings. The rules cover
 * the failures the showcase can produce; an AI explanation can be added on top when an AI service is set.
 */
export function diagnose(run, definition) {
    if (run.status !== 'Failed' || !run.error) {
        return null;
    }
    const step = stepOf(definition, run.error.stepId);
    const stepId = String(step && step.id || '');
    const name = step ? (step.label || stepId) : 'A step';
    const code = run.error.code || '';
    const http = /^API_HTTP_(\d{3})$/.exec(code);
    if (http && step) {
        const status = Number(http[1]);
        const retry = step.errorHandling && step.errorHandling.retryPolicy;
        const retries = !!(retry && retry.enabled && (retry.maxAttempts || 0) > 1);
        if (status >= 500 && !retries) {
            return {
                title: '“' + name + '” failed because the service was briefly unavailable',
                whatHappened: 'The service answered ' + status + ' (' + run.error.message + ') on the only attempt. The step ' +
                    'doesn’t retry, so one short outage stopped the whole run and nothing after it happened.',
                fix: {
                    description: ['Retry up to 3 times, 5 seconds apart', 'Keep everything else as it is'],
                    apply: (d) => withStep(d, stepId, (s) => {
                        s.errorHandling = Object.assign({}, s.errorHandling, { retryPolicy: { enabled: true, maxAttempts: 3, delayMs: 5000 } });
                    })
                }
            };
        }
        return {
            title: '“' + name + '” failed: the service answered ' + status,
            whatHappened: 'The request was refused with ' + status + ' (' + run.error.message + ')' +
                (retries ? ' after every retry.' : '.') + ' Check the step’s URL and credential reference, then run again.'
        };
    }
    if (code === 'NO_HANDLER') {
        return {
            title: '“' + name + '” has nothing to run it',
            whatHappened: 'This step is completed by the application, but no handler was connected for it, so it failed straight away.'
        };
    }
    if (code === 'REQUEST_CANCELLED') {
        return {
            title: '“' + name + '” was blocked',
            whatHappened: 'The application blocked this request, usually because its address isn’t on the approved list.'
        };
    }
    return { title: '“' + name + '” failed', whatHappened: run.error.message + (code ? ' (' + code + ')' : '') };
}
