// Só desenvolvimento (`npm run dev`, abre /dev.html?f=full): monta a página com um pacote de fixtures/.
// Não entra no build do relatório.
import { mount } from './mount';

const fixtures = import.meta.glob('../fixtures/*.json', { query: '?raw', import: 'default' });
const name = new URLSearchParams(location.search).get('f') ?? 'full';
const load = fixtures[`../fixtures/${name}.json`];
const root = document.getElementById('app');
if (load && root) void load().then((text) => mount(text as string, root));
