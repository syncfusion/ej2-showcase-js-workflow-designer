import { DropDownList } from '@syncfusion/ej2-dropdowns';
import { Tab } from '@syncfusion/ej2-navigations';
import { h } from '../../dom.js';
import { button, openDialog, textField } from '../../components/controls.js';
import { backendJson } from '../../services/backend.js';
import { notify } from '../../services/feedback.js';
import { expectWebhook, camelCaseKeys } from '../../services/webhook.js';

export const TEAMS = ['UX', 'Diagram', 'Workflow Designer', 'Core'];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Create Ticket: name, email, product team and query only. The workflow picks the engineer. */
export function openCreateTicketDialog() {
    let name = 'John Doe';
    let email = 'john.doe@northwind.test';
    let team = 'Diagram';
    let query = 'Diagram nodes are not updated correctly after changing the data source dynamically.';
    let busy = false;
    const error = h('p', { class: 'sc-error', role: 'alert', hidden: true });
    const showError = (message) => { error.textContent = message; error.hidden = !message; };

    const teamInput = h('input');
    const teamBox = new DropDownList({
        dataSource: TEAMS, value: team, placeholder: 'Product team', floatLabelType: 'Always', popupHeight: '220px',
        change: (e) => { team = String(e.value); }
    });
    // The dropdown wraps its input in place, so the input needs a parent before it is rendered.
    const teamField = h('div', { class: 'sc-field' }, teamInput);
    teamBox.appendTo(teamInput);

    const create = button('Create ticket', { isPrimary: true }, () => {
        const request = { customerName: name.trim(), email: email.trim(), query: query.trim(), productTeam: team };
        if (!request.customerName || !EMAIL.test(request.email) || !request.query) {
            showError('Enter a name, a valid email address and the query.');
            return;
        }
        busy = true;
        create.disabled = busy;
        backendJson('/api/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) })
            .then((result) => {
                const ticket = camelCaseKeys(result.ticket);
                expectWebhook(ticket);
                notify('info', 'Ticket submitted', String(ticket.ticketId) + ' was sent to the workflow for assignment.');
                dialog.close();
            })
            .catch((e) => { showError(e.message); notify('error', 'Ticket not submitted', e.message); create.disabled = false; });
    });
    const dialog = openDialog({
        title: 'Create a support ticket',
        body: h('div', { class: 'sc-form' },
            textField('Name', name, (v) => { name = v; }).element,
            textField('Email', email, (v) => { email = v; }, { type: 'email' }).element,
            teamField,
            textField('Query', query, (v) => { query = v; }, { multiline: true }).element,
            error),
        footer: [button('Cancel', {}, () => dialog.close()), create]
    });
    return dialog;
}

function initials(name) {
    return (name || '').split(' ').filter((part) => !!part).map((part) => part.charAt(0)).join('').slice(0, 2);
}

function engineerRow(e) {
    return h('div', { class: 'eng-row' + (e.isAvailable ? '' : ' is-busy') },
        h('span', { class: 'sc-avatar', 'aria-hidden': 'true' }, initials(e.engineerName)),
        h('span', { class: 'eng-text' }, h('b', null, e.engineerName), h('small', null, [e.skillLevel, e.expertise].filter((v) => !!v).join(' · '))),
        h('span', { class: 'chip ' + (e.isAvailable ? 'chip-ok' : 'chip-err') }, e.isAvailable ? 'Available' : 'Assigned'));
}

/** View Engineers: read-only, one Syncfusion Tab per product team. Opens once the lists have loaded. */
export function openViewEngineersDialog() {
    let cancelled = false;
    let dialog = null;
    Promise.all(TEAMS.map((t) => backendJson('/api/engineers?team=' + encodeURIComponent(t))))
        .then((result) => {
            if (cancelled) { return; }
            const lists = result.map((l) => (Array.isArray(l) ? l : []));
            const tab = new Tab({
                selectedItem: 1,
                items: TEAMS.map((t, i) => {
                    const list = lists[i];
                    const free = list.filter((e) => e.isAvailable).length;
                    return {
                        header: { text: t + ' (' + free + '/' + list.length + ')' },
                        content: h('div', { class: 'eng-list' }, list.length ? list.map(engineerRow) : h('p', { class: 'sc-note' }, 'No engineers in this team.'))
                    };
                })
            });
            const tabHost = h('div');
            dialog = openDialog({
                title: 'Engineers by team',
                width: '640px',
                body: h('div', { class: 'sc-form' },
                    h('p', { class: 'sc-note' }, 'Availability as the workflow sees it. Assigned engineers are not offered new tickets.'),
                    h('div', { class: 'team-tabs' }, tabHost)),
                footer: [button('Close', { isPrimary: true }, () => dialog.close())]
            });
            tab.appendTo(tabHost);
        })
        .catch((e) => notify('error', 'Backend unavailable', e.message));
    return { close: () => { cancelled = true; if (dialog) { dialog.close(); } } };
}
