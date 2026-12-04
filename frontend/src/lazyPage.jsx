import { lazy, useEffect, useState } from 'react';

/**
 * React.lazy with preloading. A screen that has already been fetched renders
 * immediately, without flashing a loading state.
 */
export const lazyPage = (factory) => {
    let Loaded;
    let pending;
    const load = () => {
        pending ??= factory().then((module) => {
            Loaded = module.default;
            return module;
        });
        return pending;
    };
    const Deferred = lazy(load);

    const Page = (props) => {
        // Chosen once per mount so a page is never remounted mid-use.
        const [Component] = useState(() => Loaded || Deferred);
        return <Component {...props} />;
    };
    Page.preload = load;
    return Page;
};

// Fetch the rest of a portal's screens while the browser is idle
export const usePreloadPages = (pages) => {
    useEffect(() => {
        const run = () => Object.values(pages).forEach((page) => page.preload().catch(() => {}));
        if (window.requestIdleCallback) {
            const id = window.requestIdleCallback(run, { timeout: 3000 });
            return () => window.cancelIdleCallback(id);
        }
        const id = setTimeout(run, 1500);
        return () => clearTimeout(id);
    }, [pages]);
};
