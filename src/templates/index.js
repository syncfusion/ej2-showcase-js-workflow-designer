import { inventoryTemplate } from './inventory/inventory.js';
import { incidentTemplate } from './incident/incident.js';
import { supportTemplate } from './support/support.js';
import { generatedTemplate, scratchTemplate } from './generated.js';

/** The real-time use cases shown in the gallery. */
export const TEMPLATES = [supportTemplate, inventoryTemplate, incidentTemplate];
/** The workflow AI Assist generated, and the empty workflow of Create from scratch. Never listed as templates. */
export const GENERATED = generatedTemplate;
export const SCRATCH = scratchTemplate;

const scratchInstances = {};
const generatedInstances = {};

export function findTemplate(id) {
    if (id.indexOf('scratch-') === 0) {
        // One stable object per project, so the designer is not rebuilt on every render.
        return scratchInstances[id] || (scratchInstances[id] = Object.assign({}, scratchTemplate, { id: id }));
    }
    if (id.indexOf('generated-') === 0) {
        return generatedInstances[id] || (generatedInstances[id] = Object.assign({}, generatedTemplate, { id: id }));
    }
    return TEMPLATES.concat([GENERATED, SCRATCH]).filter((t) => t.id === id)[0];
}
