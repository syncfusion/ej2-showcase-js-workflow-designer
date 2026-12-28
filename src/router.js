/** A hash router: '#/build/support' is the path '/build/support'. */
export function currentPath() {
    const hash = window.location.hash.replace(/^#/, '');
    return hash || '/';
}

export function navigate(path, replace) {
    if (replace) {
        window.location.replace('#' + path);
    } else {
        window.location.hash = path;
    }
}

/** Matches a path against the routes `{ pattern: '/build/:templateId', render(params) }`; the last route with '*' is the fallback. */
export function matchRoute(routes, path) {
    const parts = path.split('/').filter((p) => !!p);
    for (let i = 0; i < routes.length; i++) {
        const pattern = routes[i].pattern;
        if (pattern === '*') {
            return { route: routes[i], params: {} };
        }
        const want = pattern.split('/').filter((p) => !!p);
        if (want.length !== parts.length) {
            continue;
        }
        const params = {};
        const ok = want.every((segment, index) => {
            if (segment.charAt(0) === ':') {
                params[segment.slice(1)] = decodeURIComponent(parts[index]);
                return true;
            }
            return segment === parts[index];
        });
        if (ok) {
            return { route: routes[i], params: params };
        }
    }
    return null;
}

/**
 * Renders the matching route into `outlet` and again on every hash change. A route's `render(params)` returns
 * `{ nodes, dispose }`, or `{ redirect: '/path' }`. The previous view is always disposed first. Returns a stop function.
 */
export function startRouter(routes, outlet, onRoute) {
    let view = null;
    const show = () => {
        if (view && view.dispose) {
            view.dispose();
        }
        view = null;
        while (outlet.firstChild) {
            outlet.removeChild(outlet.firstChild);
        }
        const path = currentPath();
        const found = matchRoute(routes, path);
        const result = found.route.render(found.params);
        if (result.redirect) {
            navigate(result.redirect, true);
            if (currentPath() === path) {
                show();
            }
            return;
        }
        view = result;
        result.nodes.forEach((n) => outlet.appendChild(n));
        if (result.mount) {
            result.mount();
        }
        if (onRoute) {
            onRoute(path);
        }
    };
    window.addEventListener('hashchange', show);
    show();
    return () => {
        window.removeEventListener('hashchange', show);
        if (view && view.dispose) { view.dispose(); }
    };
}
