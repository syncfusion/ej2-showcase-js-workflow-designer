import { NumericTextBox } from '@syncfusion/ej2-inputs';
import { h } from '../../dom.js';
import { button, openDialog, textField } from '../../components/controls.js';
import { backendJson } from '../../services/backend.js';
import { notify } from '../../services/feedback.js';
import { expectWebhook } from '../../services/webhook.js';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const currency = (value) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

/** Loads the inventory, then calls `show(list)`. Shows a toast and opens nothing when the API cannot be reached. */
function withInventory(show) {
    let cancelled = false;
    let dialog = null;
    backendJson('/api/inventory')
        .then((list) => { if (!cancelled) { dialog = show(Array.isArray(list) ? list : []); } })
        .catch((e) => notify('error', 'Inventory API unavailable', e.message));
    return { close: () => { cancelled = true; if (dialog) { dialog.close(); } } };
}

/**
 * Place Order: any positive whole quantity, including more than is in stock. The workflow decides whether the order
 * can be filled; nothing changes the inventory until its commit step runs.
 */
export function openPlaceOrderDialog() {
    return withInventory((inventory) => {
        let name = 'Jane Smith';
        let email = 'jane.smith@northwind.test';
        const quantities = {};
        let busy = false;
        const error = h('p', { class: 'sc-error', role: 'alert', hidden: true });
        const total = h('strong', { class: 'inv-total' }, currency(0));
        const showError = (message) => { error.textContent = message; error.hidden = !message; };
        const valid = (q) => q === null || q === undefined || (Number.isInteger(q) && q >= 0);
        const chosen = () => Object.keys(quantities).filter((id) => (quantities[id] || 0) > 0);
        const place = button('Place order', { isPrimary: true }, () => {
            if (!name.trim() || !EMAIL.test(email.trim())) { showError('Enter the customer name and a valid email address.'); return; }
            const ids = chosen();
            if (!ids.length) { showError('Choose a quantity of at least 1 for one product.'); return; }
            busy = true;
            place.disabled = busy;
            const order = { customerName: name.trim(), customerEmail: email.trim(), items: ids.map((id) => ({ productId: id, quantity: quantities[id] })) };
            backendJson('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(order) })
                .then((result) => {
                    expectWebhook({ orderId: result.orderId, customerName: order.customerName, customerEmail: order.customerEmail, items: order.items });
                    notify('info', 'Order submitted', result.orderId + ' was sent to the workflow for validation.');
                    dialog.close();
                })
                .catch((e) => { showError(e.message); notify('error', 'Order not placed', e.message); busy = false; refresh(); });
        });
        const refresh = () => {
            total.textContent = currency(inventory.reduce((sum, p) => sum + (quantities[p.id] || 0) * p.price, 0));
            place.disabled = !(chosen().length > 0 && Object.keys(quantities).every((id) => valid(quantities[id])) && !busy);
        };
        const products = inventory.map((p) => {
            const input = h('input', { 'aria-label': 'Quantity of ' + p.name });
            const card = h('article', { class: 'inv-product' },
                h('div', { class: 'inv-product-icon', 'aria-hidden': 'true' }, p.icon),
                h('div', { class: 'inv-product-category' }, p.category),
                h('h3', null, p.name),
                h('div', { class: 'inv-product-price' }, currency(p.price)),
                input);
            // No maximum: an order larger than the stock is allowed, so the "insufficient stock" branch can be tested.
            new NumericTextBox({
                min: 0, value: 0, step: 1, decimals: 0, validateDecimalOnType: true, format: 'n0', showSpinButton: true, width: '130px',
                htmlAttributes: { 'aria-label': 'Quantity of ' + p.name },
                change: (e) => {
                    quantities[p.id] = e.value;
                    showError(valid(e.value) ? '' : 'Enter a whole number of 0 or more.');
                    refresh();
                }
            }).appendTo(input);
            return card;
        });
        const dialog = openDialog({
            title: 'Place an order',
            width: '860px',
            body: h('div', { class: 'sc-form' },
                h('div', { class: 'sc-row' },
                    textField('Customer name', name, (v) => { name = v; }).element,
                    textField('Email address', email, (v) => { email = v; }, { type: 'email' }).element),
                h('div', { class: 'inv-grid' }, products),
                error,
                h('div', { class: 'inv-footer' }, h('span', null, 'Order total'), total)),
            footer: [button('Cancel', {}, () => dialog.close()), place]
        });
        refresh();
        return dialog;
    });
}

/** View Inventory: the whole collection, read-only, with low and empty stock flagged. */
export function openViewInventoryDialog() {
    return withInventory((inventory) => {
        const units = inventory.reduce((sum, p) => sum + p.stock, 0);
        const rows = inventory.map((p) => {
            const level = p.stock <= 0 ? ['Out of stock', 'chip-err'] : p.stock < 4 ? ['Low', 'chip-warn'] : ['In stock', 'chip-ok'];
            return h('tr', { class: p.stock <= 0 ? 'is-empty' : '' },
                h('td', null, h('span', { class: 'inv-row-icon', 'aria-hidden': 'true' }, p.icon), p.name),
                h('td', null, p.category),
                h('td', { class: 'num' }, currency(p.price)),
                h('td', { class: 'num' }, String(p.stock)),
                h('td', null, h('span', { class: 'chip ' + level[1] }, level[0])));
        });
        const dialog = openDialog({
            title: 'Inventory',
            width: '760px',
            body: h('div', { class: 'sc-form' },
                h('p', { class: 'sc-note' }, units + ' units across ' + inventory.length + ' products. Stock changes only when the workflow commits an order.'),
                h('div', { class: 'table-wrap' },
                    h('table', { class: 'data-table' },
                        h('thead', null, h('tr', null,
                            h('th', { scope: 'col' }, 'Product'), h('th', { scope: 'col' }, 'Category'), h('th', { scope: 'col', class: 'num' }, 'Price'),
                            h('th', { scope: 'col', class: 'num' }, 'Available'), h('th', { scope: 'col' }, 'Status'))),
                        h('tbody', null, rows)))),
            footer: [button('Close', { isPrimary: true }, () => dialog.close())]
        });
        return dialog;
    });
}
