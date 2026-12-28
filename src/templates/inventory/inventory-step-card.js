import { h, s } from '../../dom.js';
import { NODE_ICON_PATHS, NODE_VISUALS } from './step-data.js';

function icon(name) {
    return s('svg', { class: 'inv-node-svg', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
        s('path', { d: NODE_ICON_PATHS[name] || NODE_ICON_PATHS.database, fill: 'currentColor' }));
}

function executionMark(state) {
    if (state === 'running') {
        return h('span', { class: 'inv-run-orbit', 'aria-label': 'Running' }, h('i'));
    }
    if (state === 'completed' || state === 'failed') {
        return h('span', { class: 'inv-result inv-result--' + (state === 'completed' ? 'success' : 'failed'), 'aria-label': state === 'completed' ? 'Completed' : 'Failed' },
            icon(state === 'completed' ? 'check' : 'cross'));
    }
    return null;
}

/** The Inventory template's step card. */
export function buildInventoryStepCard({ step, state, selected }) {
    const id = String(step.id);
    const visual = NODE_VISUALS[id] ||
        { eyebrow: String(step.stepType), accent: '#64748b', soft: '#f1f5f9', shape: 'round', icon: 'database', shortName: step.label || id };
    return h('div', {
        class: 'inv-node inv-node--' + visual.shape + ' inv-node--' + state + (selected ? ' inv-node--selected' : ''),
        style: { '--node-accent': visual.accent, '--node-soft': visual.soft },
        'aria-current': selected ? 'true' : 'false',
        'aria-label': visual.shortName + ', ' + visual.eyebrow + ', ' + state
    },
        h('div', { class: 'inv-node-shape' }, h('span', { class: 'inv-node-icon' }, icon(visual.icon)), executionMark(state)),
        h('div', { class: 'inv-node-copy' },
            h('div', { class: 'inv-node-type' }, visual.eyebrow),
            h('div', { class: 'inv-node-name' }, visual.shortName)));
}
