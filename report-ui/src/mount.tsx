// Monta a página a partir do texto do bloco de dados. Sem dados ou com versão mais nova: uma frase, nunca tela quebrada.
import { render } from 'preact';
import { App } from './App';
import { readBundle } from './data';
import { textsFor } from './i18n';
import './theme/style.css';

export function mount(dataText: string | null, root: HTMLElement): void {
  const r = readBundle(dataText);
  if (r.ok) { render(<App b={r.bundle} />, root); return; }
  const T = textsFor(navigator.language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en');
  render(<main class="layout"><p class="banner">{T.M[r.reason === 'newer' ? 'ui.newer' : 'ui.missing']}</p></main>, root);
}
