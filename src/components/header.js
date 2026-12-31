import { h, s } from '../dom.js';

const icon = (strokeWidth, children, extra) =>
    s('svg', Object.assign({ width: '18', height: '18', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': strokeWidth, 'aria-hidden': 'true' }, extra), children);

/** The top bar. `update(path)` marks the current page in the navigation. */
export function createHeader() {
    const templates = h('a', { href: '#/' },
        icon('1.7', [s('rect', { x: '4', y: '4', width: '7', height: '7', rx: '1.5' }), s('rect', { x: '13', y: '4', width: '7', height: '7', rx: '1.5' }),
            s('rect', { x: '4', y: '13', width: '7', height: '7', rx: '1.5' }), s('rect', { x: '13', y: '13', width: '7', height: '7', rx: '1.5' })]), 'Templates');
    const monitor = h('a', { href: '#/monitor' },
        icon('1.7', s('path', { d: 'M3 12h4l2.5-6 5 12 2.5-6H21' }), { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), 'Monitor');
    const element = h('header', { class: 'app-header' },
        h('a', { class: 'brand', href: '#/', 'aria-label': 'Workflow Designer home' },
            h('span', { class: 'brand-mark', 'aria-hidden': 'true' },
                s('svg', { width: '18', height: '18', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2' },
                    s('rect', { x: '3', y: '4', width: '6', height: '5', rx: '1' }), s('rect', { x: '15', y: '15', width: '6', height: '5', rx: '1' }),
                    s('path', { d: 'M9 6.5h4a2 2 0 0 1 2 2v6.5' }))),
            h('span', { class: 'brand-name' }, 'Workflow Designer')),
        h('span', { class: 'spacer' }),
        h('nav', { class: 'app-nav', 'aria-label': 'Main' }, templates, monitor));
    const update = (path) => {
        const onMonitor = path.indexOf('/monitor') === 0;
        if (onMonitor) { templates.removeAttribute('aria-current'); monitor.setAttribute('aria-current', 'page'); }
        else { templates.setAttribute('aria-current', 'page'); monitor.removeAttribute('aria-current'); }
    };
    return { element: element, update: update };
}
