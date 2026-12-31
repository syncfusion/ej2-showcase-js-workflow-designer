/** The AI server used by AI Assist and by every AI step in the showcase. */
export const AI_SERVER_URL = 'https://ai-sbservice.syncfusion.com/api/workflow-designer';
/** The hosted API, used whenever the page is not served from the local machine. */
const DEPLOYED_BACKEND_URL = 'https://ej2services.syncfusion.com/react/development';
const LOCAL_BACKEND_URL = 'http://localhost:62870';
/** Local pages talk to the locally running API; any other host talks to the deployed one. */
function defaultBackendUrl() {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ? LOCAL_BACKEND_URL : DEPLOYED_BACKEND_URL;
}
export const SAMPLE_CONFIG = {
    aiAssistUrl: (typeof __AI_ASSIST_URL__ !== 'undefined' && __AI_ASSIST_URL__) || AI_SERVER_URL,
    backendBaseUrl: (typeof __BACKEND_BASE_URL__ !== 'undefined' && __BACKEND_BASE_URL__) || defaultBackendUrl()
};
