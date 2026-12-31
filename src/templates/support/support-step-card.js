import { h, s } from '../../dom.js';
import { ICONS, META } from './step-data.js';

function svgIcon(name, className) {
    const status = name.indexOf('status-') === 0;
    return s('svg', { viewBox: '0 0 24 24', class: className, 'aria-hidden': 'true' },
        s('path', Object.assign({ d: ICONS[name] || ICONS.format, fill: status ? 'none' : 'currentColor' },
            status ? { stroke: 'currentColor', 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : {})));
}

function webhookLogo() {
    return h('span', { class: 'support-webhook-logo' },
        s('svg', { viewBox: '0 0 32 32', class: 'support-webhook-svg', 'aria-hidden': 'true' },
            s('rect', { x: '1', y: '1', width: '30', height: '30', rx: '9', fill: '#ff4f12' }),
            s('path', { d: 'M9 8.5h14v15H9v-15Zm4 4v7h6v-7h-6Zm0 7 3 3 3-3h-6Z', fill: '#ffffff' })));
}

function stateBadge(state) {
    if (state === 'idle') {
        return null;
    }
    return h('span', { class: 'support-state support-state--' + state },
        state === 'running'
            ? [h('span', { class: 'support-state-spinner' }), h('span', { class: 'support-state-text' }, 'Running')]
            : [svgIcon(state === 'completed' ? 'status-check' : 'status-cross', 'support-state-icon'),
                h('span', { class: 'support-state-text' }, state === 'completed' ? 'Completed' : 'Failed')]);
}

/** The Support ticket template's step card. */
export function buildSupportStepCard({ step, state, selected }) {
    const meta = META[String(step.id)] || { label: String(step.stepType), tint: '#64748b', icon: 'format', description: 'Workflow operation.' };
    const isTrigger = step.stepType === 'WebhookTrigger';
    return h('div', {
        class: 'support-card support-card--' + state + (selected ? ' support-card--selected' : '') + (isTrigger ? ' support-card--trigger' : ''),
        style: { '--support-accent': meta.tint },
        'aria-current': selected ? 'true' : 'false',
        role: 'group',
        'aria-label': step.label + ', ' + meta.label + ', ' + state
    },
        isTrigger ? h('span', { class: 'support-trigger-label' }, h('span', { class: 'support-trigger-play' }, '▷'), h('span', null, 'Trigger')) : null,
        stateBadge(state),
        h('div', { class: 'support-card-body' },
            h('span', { class: 'support-card-icon' }, isTrigger ? webhookLogo() : svgIcon(meta.icon, 'support-card-icon-svg')),
            h('div', { class: 'support-card-copy' },
                h('div', { class: 'support-card-name' }, step.label),
                h('div', { class: 'support-card-desc' }, meta.description))),
        h('span', { class: 'support-card-notch' }));
}
