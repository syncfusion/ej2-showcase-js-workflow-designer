import { Button } from '@syncfusion/ej2-buttons';
import { TextBox } from '@syncfusion/ej2-inputs';
import { Dialog } from '@syncfusion/ej2-popups';
import { h } from '../dom.js';

/** Destroys every Syncfusion control inside `root` (and `root` itself), so no instance or listener outlives its DOM. */
export function destroyControls(root) {
    const nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('.e-control')));
    nodes.forEach((node) => {
        (node.ej2_instances || []).slice().forEach((instance) => { if (!instance.isDestroyed) { instance.destroy(); } });
    });
}

/** A Syncfusion Button. `options` are Button properties; `onClick` runs on click. */
export function button(content, options, onClick) {
    const element = h('button', { type: 'button' });
    new Button(Object.assign({ content: content }, options)).appendTo(element);
    if (onClick) {
        element.addEventListener('click', onClick);
    }
    return element;
}

/** A Syncfusion TextBox with a floating label. `onChange(value)` reports every edit. Returns `{ element, box }`. */
export function textField(label, value, onChange, options) {
    const opts = options || {};
    const input = opts.multiline ? h('textarea') : h('input', { type: opts.type || 'text' });
    const box = new TextBox({
        placeholder: label,
        // 'Always': the fields open filled, so an 'Auto' label would animate up as the dialog appears.
        floatLabelType: 'Always',
        value: value,
        multiline: !!opts.multiline,
        input: (e) => onChange(String(e.value === undefined || e.value === null ? '' : e.value)),
        change: (e) => onChange(String(e.value === undefined || e.value === null ? '' : e.value))
    });
    const element = h('div', { class: 'sc-field' }, input);
    box.appendTo(input);
    return { element: element, box: box };
}

/**
 * A modal Syncfusion Dialog with a body and a footer. `footer` is an array of elements. Returns `{ close, dialog, element }`;
 * closing destroys the dialog, its controls and its DOM. `onClose` runs once, however the dialog closes.
 */
export function openDialog(options) {
    const host = h('div', { class: 'dialog-host' });
    document.body.appendChild(host);
    const footerHost = h('div', { class: 'dialog-footer' }, options.footer || []);
    let closed = false;
    const finish = () => {
        if (closed) {
            return;
        }
        closed = true;
        destroyControls(host);
        host.remove();
        if (options.onClose) {
            options.onClose();
        }
    };
    const dialog = new Dialog({
        header: options.title,
        isModal: true,
        showCloseIcon: true,
        closeOnEscape: true,
        width: options.width || '560px',
        target: document.body,
        cssClass: 'showcase-dialog',
        animationSettings: { effect: 'None' },
        content: options.body,
        footerTemplate: '<div class="dialog-footer-slot"></div>',
        close: finish
    });
    const element = h('div');
    host.appendChild(element);
    dialog.appendTo(element);
    const slot = dialog.element.querySelector('.dialog-footer-slot');
    if (slot) {
        slot.appendChild(footerHost);
    }
    return { dialog: dialog, element: dialog.element, close: () => { if (!closed) { dialog.hide(); finish(); } } };
}
