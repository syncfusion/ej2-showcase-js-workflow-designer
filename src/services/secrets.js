/**
 * Same rule the Workflow Designer uses to redact its own execution log: a property name that is, or ends with,
 * one of these words (ignoring case and separators) holds a secret.
 */
const SECRET_WORDS = ['password', 'passwd', 'token', 'apikey', 'secret', 'authorization', 'credential', 'authref',
    'cookie', 'privatekey', 'signature', 'clientsecret', 'accesstoken', 'refreshtoken'];
export function isSecretKey(key) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    return SECRET_WORDS.some((word) => normalized === word
        || (normalized.length > word.length && normalized.substring(normalized.length - word.length) === word));
}
/** A copy of `value` with the value of every secret-looking property replaced by [REDACTED]. */
export function redactSecrets(value) {
    if (Array.isArray(value)) {
        return value.map((item) => redactSecrets(item));
    }
    if (value && typeof value === 'object') {
        const result = {};
        Object.keys(value).forEach((key) => {
            result[key] = isSecretKey(key) ? '[REDACTED]' : redactSecrets(value[key]);
        });
        return result;
    }
    return value;
}
/** Formats a value for display: indented JSON, secrets redacted, long values cut. */
export function prettyJson(value, limit = 6000) {
    const text = JSON.stringify(redactSecrets(value), null, 2);
    if (text === undefined) {
        return '';
    }
    return text.length > limit ? text.slice(0, limit) + '\n… (shortened)' : text;
}
/**
 * A copy of a workflow with the named custom-step fields emptied, so a token typed into a step's Properties
 * is never written to storage. `sensitive` maps a custom step id to the field keys to clear.
 */
export function stripSensitiveFields(definition, sensitive) {
    const copy = JSON.parse(JSON.stringify(definition));
    copy.workflowSteps.forEach((step) => {
        const keys = (step.customStepId && sensitive[step.customStepId]) || [];
        const props = step.props;
        if (props) {
            keys.forEach((key) => { if (key in props) {
                props[key] = '';
            } });
        }
    });
    return copy;
}
