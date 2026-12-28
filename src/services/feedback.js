let showToast = null;
let showConfirm = null;
export function registerToast(handler) {
    showToast = handler;
}
export function registerConfirm(handler) {
    showConfirm = handler;
}
/** Shows a Syncfusion Toast at the bottom right of the page. `content` is plain text. */
export function notify(kind, title, content) {
    if (showToast) {
        showToast(kind, title, content);
    }
}
/** Opens the confirmation dialog. Resolves true when the user confirms. */
export function confirmDialog(title, message, confirmLabel) {
    return new Promise((resolve) => {
        if (showConfirm) {
            showConfirm({ title, message, confirmLabel, resolve });
        }
        else {
            resolve(false);
        }
    });
}
export function escapeHtml(text) {
    return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
}
