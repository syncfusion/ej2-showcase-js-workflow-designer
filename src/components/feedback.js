import { Toast } from '@syncfusion/ej2-notifications';
import { h } from '../dom.js';
import { escapeHtml, registerToast, registerConfirm } from '../services/feedback.js';
import { button, openDialog } from './controls.js';

const TOAST_CLASS = { success: 'e-toast-success', error: 'e-toast-danger', info: 'e-toast-info', warning: 'e-toast-warning' };

/** The single Syncfusion Toast of the app (bottom right). Everything else shows messages through `notify`. */
export function mountToastHost() {
    const host = h('div', { class: 'toast-host' }, h('div'));
    document.body.appendChild(host);
    const toast = new Toast({
        position: { X: 'Right', Y: 'Bottom' },
        timeOut: 5000,
        extendedTimeout: 2000,
        showCloseButton: true,
        newestOnTop: true,
        width: 380,
        target: document.body
    });
    toast.appendTo(host.firstChild);
    registerToast((kind, title, content) => {
        toast.show({ title: escapeHtml(title), content: escapeHtml(content), cssClass: TOAST_CLASS[kind] });
    });
    return () => { registerToast(null); toast.destroy(); host.remove(); };
}

/** The confirmation dialog behind `confirmDialog(...)`. */
export function mountConfirmHost() {
    registerConfirm((request) => {
        let answered = false;
        const answer = (value) => {
            if (answered) { return; }
            answered = true;
            request.resolve(value);
            dialog.close();
        };
        const dialog = openDialog({
            title: request.title,
            width: '440px',
            body: h('p', { class: 'sc-note' }, request.message),
            footer: [button('Cancel', {}, () => answer(false)), button(request.confirmLabel, { isPrimary: true }, () => answer(true))],
            onClose: () => answer(false)
        });
    });
    return () => registerConfirm(null);
}
