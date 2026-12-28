import '../styles/App.css';
import { h } from './dom.js';
import { startRouter } from './router.js';
import { createHeader } from './components/header.js';
import { createGallery } from './components/gallery.js';
import { createStudio } from './components/studio.js';
import { createMonitor } from './components/monitor.js';
import { mountToastHost, mountConfirmHost } from './components/feedback.js';
import { findTemplate } from './templates/index.js';
import { isGeneratedId, loadDraft, loadWorkflow, newScratchId } from './services/store.js';

const MODES = ['mode-home', 'mode-build', 'mode-monitor'];

/** The route decides the page mode; the styles use it to show the gallery, the designer or the monitor. */
function setMode(mode) {
    document.body.classList.remove.apply(document.body.classList, MODES);
    document.body.classList.add('mode-' + mode);
}

const routes = [
    {
        pattern: '/',
        // Home keeps a designer with a hidden surface, only for AI Assist. It is recreated on every visit.
        render: () => {
            setMode('home');
            const gallery = createGallery();
            const studio = createStudio(null);
            const main = h('main', { id: 'app', class: 'app-main', tabindex: '-1' }, gallery.element);
            return { nodes: [main, studio.element], mount: studio.mount, dispose: () => { gallery.dispose(); studio.dispose(); } };
        }
    },
    {
        pattern: '/build/:templateId',
        render: (params) => {
            const templateId = params.templateId;
            // "Create from scratch" always opens a fresh project instance.
            if (templateId === 'scratch') {
                return { redirect: '/build/' + newScratchId() };
            }
            const template = findTemplate(templateId);
            const missingGenerated = isGeneratedId(templateId) && !(loadDraft(templateId) || loadWorkflow(templateId));
            if (!template || missingGenerated) {
                return { redirect: '/' };
            }
            setMode('build');
            const studio = createStudio(template.id);
            return { nodes: [studio.element], mount: studio.mount, dispose: studio.dispose };
        }
    },
    {
        pattern: '/monitor',
        render: () => monitorView('')
    },
    {
        pattern: '/monitor/:runId',
        render: (params) => monitorView(params.runId)
    },
    { pattern: '*', render: () => ({ redirect: '/' }) }
];

function monitorView(runId) {
    setMode('monitor');
    const monitor = createMonitor(runId);
    return { nodes: [h('main', { id: 'app', class: 'app-main', tabindex: '-1' }, monitor.element)], dispose: monitor.dispose };
}

function start() {
    const root = document.getElementById('root');
    const header = createHeader();
    const outlet = h('div', { class: 'app-outlet', style: { display: 'contents' } });
    root.appendChild(header.element);
    root.appendChild(outlet);
    mountToastHost();
    mountConfirmHost();
    startRouter(routes, outlet, header.update);
}

start();
