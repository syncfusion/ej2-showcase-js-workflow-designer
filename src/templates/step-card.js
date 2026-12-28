import { h, s } from '../dom.js';

let cardCounter = 0;

/**
 * The Workflow Designer's `stepTemplate` expects a function that returns an element. `buildCard({ step, state, selected, uid })`
 * returns the card; `state` is lower-case (idle, running, completed or failed) and `uid` is unique to the card, for SVG ids
 * that must not collide between cards.
 */
export function stepTemplateFrom(buildCard) {
    return (isSelected) => (args) => buildCard({
        step: args.step,
        state: String(args.state || 'Idle').toLowerCase(),
        selected: isSelected(String(args.step.id)),
        uid: cardCounter++
    });
}

/** The status mark shown on completed and failed cards. */
export const STATUS_ICONS = {
    completed: 'M5 12.5l4.5 4.5L19 7.5',
    failed: 'M6 6l12 12M18 6L6 18',
    running: 'M12 3a9 9 0 1 0 9 9'
};

export function statusBadge(prefix, state) {
    if (!STATUS_ICONS[state]) {
        return null;
    }
    return h('span', { class: prefix + '-status ' + prefix + '-status--' + state, role: 'img', 'aria-label': state },
        s('svg', { viewBox: '0 0 24 24', class: prefix + '-status-svg', 'aria-hidden': 'true', focusable: 'false' },
            s('path', { d: STATUS_ICONS[state], fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
}
