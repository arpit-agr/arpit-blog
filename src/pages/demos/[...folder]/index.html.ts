import { demoFileRoute } from '@utils/loadDemos';

// A demo's index.html, which <Demo> loads in an iframe. See `@utils/loadDemos`.
export const { getStaticPaths, GET } = demoFileRoute('index.html', 'text/html');
