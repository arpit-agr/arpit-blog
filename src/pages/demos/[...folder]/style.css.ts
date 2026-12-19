import { demoFileRoute } from '@utils/loadDemos';

// A demo's style.css, which its index.html loads as ./style.css. See `@utils/loadDemos`.
export const { getStaticPaths, GET } = demoFileRoute('style.css', 'text/css');
