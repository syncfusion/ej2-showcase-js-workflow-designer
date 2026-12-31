import { JSDOM } from 'jsdom';

/** Installs a fresh jsdom window as the globals the sources use (window, document, localStorage). */
export function installDom(url) {
    const dom = new JSDOM('<!DOCTYPE html><body><div id="root"></div></body>', { url: url || 'http://localhost/', pretendToBeVisual: true });
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    dom.window.browserDetails = {};
    Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
    globalThis.CSS = { escape: (value) => String(value).replace(/[^\w-]/g, (c) => '\\' + c), supports: () => false };
    globalThis.location = dom.window.location;
    globalThis.history = dom.window.history;
    globalThis.Node = dom.window.Node;
    globalThis.HTMLElement = dom.window.HTMLElement;
    ['NodeList', 'HTMLCollection', 'DocumentFragment', 'HTMLInputElement', 'HTMLTextAreaElement', 'MutationObserver', 'Element', 'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame'].forEach((name) => {
        globalThis[name] = dom.window[name];
    });
    return dom;
}
