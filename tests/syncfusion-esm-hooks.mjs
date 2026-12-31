import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules');

/** Node loads the CommonJS "main" of Syncfusion packages; the tests need their ES module bundle ("es2015"), as webpack uses. */
export async function resolve(specifier, context, nextResolve) {
    if (/^@syncfusion\/ej2-[a-z0-9-]+$/.test(specifier)) {
        const pkgDir = join(root, specifier);
        const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
        if (pkg.es2015) {
            return { url: pathToFileURL(join(pkgDir, pkg.es2015)).href, shortCircuit: true };
        }
    }
    return nextResolve(specifier, context);
}

/** Images are imported as their URL (webpack's file-loader), so a test gets the file name. */
export async function load(url, context, nextLoad) {
    if (/\.svg$/.test(url)) {
        return { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(url.split('/').pop()) + ';' };
    }
    return nextLoad(url, context);
}
