import { handleNotify } from '../services/notify.js';
/** Notify is simulated; Custom steps have no handler, because this workflow belongs to the user, not the showcase. */
const ownWorkflowHandlers = {
    notificationRequested: handleNotify,
    customStepRequested: (args) => {
        args.fail(new Error('Custom steps need an application handler, which the showcase does not provide for your own workflows.'));
    }
};
const ownWorkflow = (id, title, workflow) => ({
    id, team: '', title, pain: '', fix: '', tags: [], howToRun: '', workflow,
    aiAssist: true, stepDelay: 350, customSteps: [], sensitiveFields: {},
    handlers: ownWorkflowHandlers
});
/** The workflow AI Assist generated on the home page. */
export const generatedTemplate = ownWorkflow('generated', 'AI-generated workflow', () => ({ schemaVersion: '1.0', id: 'generated-workflow', name: 'Generated workflow', workflowSteps: [], workflowConnections: [] }));
/** Create from scratch: an empty canvas. */
export const scratchTemplate = ownWorkflow('scratch', 'New workflow', () => ({ schemaVersion: '1.0', id: 'my-workflow', name: 'My workflow', workflowSteps: [], workflowConnections: [] }));
