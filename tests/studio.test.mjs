import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './helpers.mjs';

beforeEach(() => {
    installDom('http://localhost/#/');
    globalThis.fetch = () => Promise.reject(new Error('offline'));
});

// Opening a template loads a workflow into the diagram, which needs real SVG layout; jsdom cannot do that,
// so the save, reset, draft and action bar flows are not covered here (see PARITY.md, "Not verified").
test('studio: home mounts a designer for AI Assist only, has no action bar, and dispose removes the unload listener', async () => {
    const { createStudio } = await import('../src/components/studio.js');
    const studio = createStudio(null);
    document.body.appendChild(studio.element);
    studio.mount();
    assert.ok(studio.element.querySelector('.e-workflow-designer'));
    assert.equal(studio.element.querySelector('.actionbar'), null);
    studio.dispose();
    const event = new window.Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
});

test('support template: the product team webhook field is a DropDown with the four teams', async () => {
    const { readFileSync } = await import('node:fs');
    const workflow = JSON.parse(readFileSync(new URL('../src/templates/support/workflow.json', import.meta.url), 'utf8'));
    const trigger = workflow.workflowSteps.find((step) => step.stepType === 'WebhookTrigger');
    const field = trigger.props.payloadSchema.find((item) => item.name === 'productTeam');
    assert.equal(field.type, 'DropDown');
    assert.deepEqual(field.options.map((o) => o.value), ['UX', 'Diagram', 'Workflow Designer', 'Core']);
});
