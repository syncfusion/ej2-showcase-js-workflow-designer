import { h, s } from '../dom.js';
import { button, destroyControls } from './controls.js';
import { TEMPLATES } from '../templates/index.js';
import { loadDraft, loadWorkflow, loadProjects, removeProject, removeGeneratedWorkflow, listGeneratedIds, isGeneratedId } from '../services/store.js';
import { confirmDialog } from '../services/feedback.js';
import { navigate } from '../router.js';
import { createHeroWorkflow } from './hero-workflow.js';

/** 24px outline icons for the template cards. */
const ICON_PATHS = {
    'support-ticket-routing': ['M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z', 'M8 8h8M8 11.5h5'],
    'inventory': ['M5 8h14l-1 12H6z', 'M9 8V6.5a3 3 0 0 1 6 0V8', 'M9.5 12.5h5'],
    'incident-commander': ['M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z', 'M12 8v4.5M12 15.8v.2'],
    'project': ['M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v8A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z'],
    'blank': ['M12 5v14M5 12h14'],
    'scratch': ['M12 5v14M5 12h14'],
    'generated': ['M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z', 'M19 15.5c.25 1.6 1 2.3 2.5 2.5-1.5.2-2.25.9-2.5 2.5-.25-1.6-1-2.3-2.5-2.5 1.5-.2 2.25-.9 2.5-2.5z']
};

export function templateIcon(id) {
    return s('svg', { viewBox: '0 0 24 24', width: '24', height: '24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
        (ICON_PATHS[id] || ICON_PATHS.generated).map((d) => s('path', { d: d })));
}

function templateCard(c) {
    const card = h('article', { class: 'gallery-card' + (isGeneratedId(c.id) ? ' gallery-card--generated' : '') });
    if (c.onDelete) {
        card.appendChild(h('button', {
            type: 'button', class: 'card-delete e-btn e-flat e-small', title: 'Delete ' + c.title, 'aria-label': 'Delete ' + c.title, onClick: c.onDelete
        }, h('span', { class: 'e-icons e-trash', 'aria-hidden': 'true' })));
    }
    const iconId = c.icon || c.id;
    card.appendChild(h('div', { class: 'card-top' },
        h('span', { class: 'card-icon card-icon--' + iconId, 'aria-hidden': 'true' }, templateIcon(iconId)),
        c.badge ? h('span', { class: 'card-badge' + (c.badge === 'AI-powered' ? ' card-badge--ai' : '') }, c.badge) : null));
    card.appendChild(h('h3', { class: 'card-title' }, c.title));
    if (c.description) { card.appendChild(h('p', { class: 'card-text' }, c.description)); }
    if (c.meta) { card.appendChild(h('p', { class: 'card-meta' }, c.meta)); }
    card.appendChild(h('div', { class: 'card-actions' },
        withLabel(button(c.action, { isPrimary: true }, () => navigate('/build/' + c.id)), c.action + ': ' + c.title)));
    return card;
}

function withLabel(element, label) {
    element.setAttribute('aria-label', label);
    return element;
}

/** The home page: the ready-made templates, and the user's own workflows. */
export function createGallery() {
    const hero = createHeroWorkflow();
    const grid = h('div', { class: 'gallery-grid' });
    const own = h('div', { class: 'gallery-grid' });
    let query = '';

    const generatedName = (id) => {
        const draft = loadDraft(id);
        const json = draft ? draft.json : loadWorkflow(id);
        try {
            const name = JSON.parse(json || '{}').name;
            return typeof name === 'string' && name.trim() ? name.trim() : 'Generated workflow';
        } catch (e) {
            return 'Generated workflow';
        }
    };
    const clear = (node) => { destroyControls(node); while (node.firstChild) { node.removeChild(node.firstChild); } };
    const renderTemplates = () => {
        clear(grid);
        const q = query.trim().toLowerCase();
        const shown = TEMPLATES.filter((t) => !q || (t.title + ' ' + t.fix + ' ' + t.tags.join(' ')).toLowerCase().indexOf(q) >= 0);
        shown.forEach((t) => grid.appendChild(templateCard({ id: t.id, title: t.title, description: t.fix, badge: t.tags.indexOf('AI') >= 0 ? 'AI-powered' : t.team, action: 'Open template' })));
        if (!shown.length) { grid.appendChild(h('p', { class: 'gallery-empty', role: 'status' }, 'No templates match “' + query + '”.')); }
    };
    const confirmRemove = (name, remove) => {
        confirmDialog('Delete workflow', 'Delete “' + name + '”? This cannot be undone.', 'Delete').then((yes) => { if (yes) { remove(); renderOwn(); } });
    };
    function renderOwn() {
        clear(own);
        own.appendChild(h('article', { class: 'gallery-card gallery-card--blank' },
            h('div', { class: 'card-top' }, h('span', { class: 'card-icon card-icon--blank', 'aria-hidden': 'true' }, templateIcon('blank'))),
            h('h3', { class: 'card-title' }, 'Create from scratch'),
            h('p', { class: 'card-text' }, 'Build a workflow on an empty canvas.'),
            h('div', { class: 'card-actions' }, withLabel(button('Create', { isPrimary: true, iconCss: 'e-icons e-plus' }, () => navigate('/build/scratch')), 'Create workflow from scratch'))));
        loadProjects().filter((p) => !!loadWorkflow(p.id)).forEach((p) => own.appendChild(templateCard({
            id: p.id, icon: 'project', title: p.name, meta: 'Edited recently', action: 'Open', onDelete: () => confirmRemove(p.name, () => removeProject(p.id))
        })));
        listGeneratedIds().filter((id) => !!(loadDraft(id) || loadWorkflow(id))).forEach((id) => {
            const name = generatedName(id);
            own.appendChild(templateCard({ id: id, icon: 'generated', title: name, meta: 'Edited recently', action: 'Open', onDelete: () => confirmRemove(name, () => removeGeneratedWorkflow(id)) }));
        });
    }

    const search = h('input', { type: 'search', placeholder: 'Search templates...', 'aria-label': 'Search templates' });
    const onInput = () => { query = search.value; renderTemplates(); };
    search.addEventListener('input', onInput);
    renderTemplates();
    renderOwn();

    const element = h('div', { class: 'home-page' }, hero.element,
        h('div', { class: 'home' },
            h('section', { class: 'gallery', 'aria-labelledby': 'gallery-title' },
                h('div', { class: 'gallery-head' }, h('h2', { id: 'gallery-title' }, 'Templates'), h('p', { class: 'gallery-sub' }, 'Start with a prebuilt workflow and adapt it to your process.')),
                h('div', { class: 'gallery-search' },
                    s('svg', { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'aria-hidden': 'true' },
                        s('circle', { cx: '11', cy: '11', r: '6.5' }), s('path', { d: 'm16 16 4.5 4.5' })),
                    search),
                grid),
            h('section', { class: 'gallery', 'aria-labelledby': 'own-title' },
                h('div', { class: 'gallery-head' }, h('h2', { id: 'own-title' }, 'Your workflows'), h('p', { class: 'gallery-sub' }, 'Create a new workflow or continue working on a saved one.')),
                own)));
    return {
        element: element,
        dispose: () => { search.removeEventListener('input', onInput); hero.dispose(); destroyControls(element); }
    };
}
