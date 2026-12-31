const SVG_NS = 'http://www.w3.org/2000/svg';

function apply(node, attrs) {
    Object.keys(attrs || {}).forEach((key) => {
        const value = attrs[key];
        if (value === null || value === undefined || value === false) {
            return;
        }
        if (key === 'class') {
            node.setAttribute('class', value);
        } else if (key === 'style' && typeof value === 'object') {
            Object.keys(value).forEach((name) => node.style.setProperty(name, value[name]));
        } else if (key.indexOf('on') === 0 && typeof value === 'function') {
            node.addEventListener(key.slice(2).toLowerCase(), value);
        } else {
            node.setAttribute(key, value === true ? '' : String(value));
        }
    });
}

function append(node, children) {
    children.forEach((child) => {
        if (Array.isArray(child)) {
            append(node, child);
        } else if (child !== null && child !== undefined && child !== false) {
            node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
        }
    });
}

/** Creates an HTML element. Text children are added as text nodes, never parsed as HTML. */
export function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    apply(node, attrs);
    append(node, children);
    return node;
}

/** Creates an SVG element. */
export function s(tag, attrs, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    apply(node, attrs);
    append(node, children);
    return node;
}

/** An SVG with one `path` per entry of `paths`. */
export function iconSvg(size, paths, attrs) {
    return s('svg', Object.assign({ viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' }, attrs),
        paths.map((d) => s('path', { d: d })));
}

export function clear(node) {
    while (node.firstChild) {
        node.removeChild(node.firstChild);
    }
}
