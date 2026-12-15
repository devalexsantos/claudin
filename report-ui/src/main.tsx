// Entrada do relatório (docs/09, seção 4.11). O script de guarda no <head> agenda uma recarga em 1 s; aqui, só se o
// arquivo chegou inteiro (último nó é o comentário CLAUDIN_END), a guarda é cancelada e a página é montada.
// Módulo: roda depois de o documento inteiro ser lido, como no Marco 0 (Q35).
import { mount } from './mount';

declare global { interface Window { __claudinGuard?: number } }

const end = document.lastChild;
if (end && end.nodeType === Node.COMMENT_NODE && (end as Comment).data === 'CLAUDIN_END') {
  if (window.__claudinGuard !== undefined) clearTimeout(window.__claudinGuard);
  const root = document.getElementById('app');
  if (root) mount(document.getElementById('claudin-data')?.textContent ?? null, root);
}
