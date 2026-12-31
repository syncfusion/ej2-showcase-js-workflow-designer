import { backendBase, backendJson } from '../../services/backend.js';
import { handleNotify } from '../../services/notify.js';
import { confirmDialog, notify } from '../../services/feedback.js';
import { stepTemplateFrom } from '../step-card.js';
import { buildInventoryStepCard } from './inventory-step-card.js';
import { openPlaceOrderDialog, openViewInventoryDialog } from './inventory-dialogs.js';
import workflowJson from './workflow.json' with { type: 'json' };
/**
 * E-commerce inventory validation and fulfilment, from the "inventorysample-enhanced" sample.
 *
 * A shopper places an order; the inventory API raises the order webhook over SignalR; the page starts the
 * workflow with `triggerWebhook`; the workflow reads stock, validates the quantities, and either commits the
 * order (reducing stock) and emails a confirmation, or emails a stock notice without changing stock.
 *
 * The API address is the one value in src/services/sample-config.ts. Emails are handled by the shared simulated
 * Notify handler; no mail credentials are asked for.
 */
/** Reset Inventory: puts the sample stock back (10 of each); separate from resetting the workflow. */
function resetInventory() {
    confirmDialog('Reset inventory', 'Put every product back to its original stock and clear pending orders? Orders already processed by the workflow are not undone.', 'Reset inventory').then((ok) => {
        if (!ok) {
            return;
        }
        backendJson('/api/inventory/reset', { method: 'POST' })
            .then(() => notify('success', 'Inventory reset', 'Every product is back to its original stock.'))
            .catch((e) => notify('error', 'Inventory not reset', e.message));
    });
}
export const inventoryTemplate = {
    id: 'inventory',
    team: 'E-commerce',
    title: 'Inventory validation and fulfilment',
    pain: 'Orders are confirmed for items we no longer have in stock.',
    fix: 'Checks every order against live stock, then confirms it or tells the customer which items are short.',
    tags: ['Webhook', 'Live API', 'SignalR'],
    howToRun: 'Open the workflow, wait for the server to connect, then select Place Order.',
    workflow: () => JSON.parse(JSON.stringify(workflowJson).split('__INVENTORY_API__').join(backendBase())),
    aiAssist: false,
    usesBackend: true,
    stepDelay: 1000,
    customSteps: [],
    sensitiveFields: {},
    stepTemplate: stepTemplateFrom(buildInventoryStepCard),
    webhook: { workflowId: 'ecommerce-inventory-maintenance', triggerId: 'InventoryOrderWebhook', path: 'orders/placed', receivedTitle: 'Order received', idKey: 'orderId' },
    actions: [
        { label: 'Place Order', primary: true, needsConnection: true, open: openPlaceOrderDialog },
        { label: 'View Inventory', open: openViewInventoryDialog },
        { label: 'Reset Inventory', run: resetInventory }
    ],
    handlers: {
        // Only the inventory API may be called from this workflow.
        beforeRequestSend: (args) => {
            if (args.requestType === 'ApiRequest' && String(args.request.url || '').indexOf(backendBase() + '/') !== 0) {
                args.cancel = true;
                notify('warning', 'Request blocked', 'This workflow may call only the backend at ' + backendBase() + '.');
            }
        },
        notificationRequested: handleNotify
    },
    // Run from the toolbar there is no order: stop at the trigger instead of failing at the next step.
    guardStep: (args) => {
        const order = args.context && args.context.input ? args.context.input.response : undefined;
        if (args.step.stepType === 'WebhookTrigger' && !(order && order.orderId)) {
            args.cancel = true;
            notify('info', 'Start with an order', 'This workflow starts when an order is placed. Select Place Order to continue.');
        }
    }
};
