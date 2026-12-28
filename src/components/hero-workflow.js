import { h } from '../dom.js';
import workflowSvg from '../../public/workflow-hero.svg';

const FADE_DISTANCE = 160;

/** Sticky hero: heading plus the animated workflow, blended into the page. Fades as the page scrolls over it. */
export function createHeroWorkflow() {
    const element = h('section', { class: 'hero', 'aria-labelledby': 'hero-title' },
        h('div', { class: 'hero-ambient', 'aria-hidden': 'true' }),
        h('div', { class: 'hero-inner' },
            h('h1', { id: 'hero-title', class: 'hero-title' }, 'From ideas to intelligent workflows'),
            h('p', { class: 'hero-sub' }, 'Connect steps, add intelligence, and let your workflow do the rest.'),
            h('div', { class: 'hero-scroll' },
                h('img', {
                    class: 'hero-art', src: workflowSvg, width: 1490, height: 344,
                    alt: 'Animated workflow: Trigger, AI Analyze and Decision lead to Auto action or Manual review, then Complete.'
                }))));
    let frame = 0;
    const update = () => {
        frame = 0;
        const p = Math.min(1, Math.max(0, window.scrollY / FADE_DISTANCE));
        element.style.setProperty('--hero-fade', String(1 - p));
    };
    const onScroll = () => { if (!frame) { frame = requestAnimationFrame(update); } };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return { element: element, dispose: () => { window.removeEventListener('scroll', onScroll); if (frame) { cancelAnimationFrame(frame); } } };
}
