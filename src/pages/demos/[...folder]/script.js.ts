import { demoFileRoute } from '@utils/loadDemos';

// A demo's script.js, which its index.html loads as ./script.js. See `@utils/loadDemos`.
export const { getStaticPaths, GET } = demoFileRoute(
	'script.js',
	'text/javascript',
);
