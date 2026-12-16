// Report entry point (docs/09, section 4.11). The guard script in <head> schedules a reload in 1 s; here, only if the
// file arrived whole (the last node is the CLAUDIN_END comment), the guard is cancelled and the page is mounted.
// Module: runs after the whole document is read, as in M0 (Q35).
import { mount } from './mount';

declare global { interface Window { __claudinGuard?: number } }

const end = document.lastChild;
if (end && end.nodeType === Node.COMMENT_NODE && (end as Comment).data === 'CLAUDIN_END') {
  if (window.__claudinGuard !== undefined) clearTimeout(window.__claudinGuard);
  const root = document.getElementById('app');
  if (root) mount(document.getElementById('claudin-data')?.textContent ?? null, root);
}
