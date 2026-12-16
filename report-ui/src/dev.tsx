// Development only (`npm run dev`, opens /dev.html?f=full): mounts the page with a bundle from fixtures/.
// Not part of the report build.
import { mount } from './mount';

const fixtures = import.meta.glob('../fixtures/*.json', { query: '?raw', import: 'default' });
const name = new URLSearchParams(location.search).get('f') ?? 'full';
const load = fixtures[`../fixtures/${name}.json`];
const root = document.getElementById('app');
if (load && root) void load().then((text) => mount(text as string, root));
