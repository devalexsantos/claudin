import type { EngineInterface, RenderElement } from 'claude-code';
import { spikeDir } from '../io/json-file';

export const PANE_ID = 'claudin-spike-pane';
/** Texto inventado que o dono cola no campo (Q34). */
export const PASTE_MARKER = 'ZEBRA-CANARIO-7781';

let resultPath = '';
let last = 'nada ainda';

export function isOurPane(requestId: unknown): boolean {
  return requestId === PANE_ID;
}

export async function openPane($: EngineInterface): Promise<string> {
  resultPath = `${await spikeDir($)}/pane-result.json`;
  try {
    const r = await $.ui.open({ id: PANE_ID, title: 'ClaudIn · prova do painel', focus: true, closeOnEscape: true, holdToasts: true });
    return r.isPlaced ? 'painel aberto' : `painel não coube: ${r.reason ?? '?'}`;
  } catch (err) {
    return `painel recusado: ${String(err).slice(0, 120)}`;
  }
}

export function renderPane($: EngineInterface, e: { surface?: unknown; viewport?: unknown }): RenderElement {
  const els = $.ui.resolve(e as never) as unknown as Record<string, unknown>;
  const Box = els['Box'] as never;
  const Text = els['Text'] as never;
  const Button = els['Button'] as never;
  const Input = els['Input'] as never | undefined;
  const surface = String(e.surface ?? '?');
  const vp = e.viewport as { columns?: number } | undefined;
  const record = (what: Record<string, unknown>) => {
    last = JSON.stringify(what);
    void $.fs.write(resultPath, JSON.stringify({ ...what, surface, columns: vp?.columns ?? null, at: Date.now() }) + '\n');
    $.ui.invalidate('ui.render');
  };
  return (h(Box, { flexDirection: 'column' },
    h(Text, null, 'Prova do painel do ClaudIn. Nada aqui é enviado a lugar nenhum.'),
    h(Text, { dimColor: true }, `superfície: ${surface} · colunas: ${vp?.columns ?? '?'}`),
    h(Box, { flexDirection: 'row' },
      h(Button, { key: 'sim', hotkey: 's', label: 'S: Sim', onPress: () => record({ pressed: 'sim' }) }),
      h(Button, { key: 'nao', hotkey: 'n', label: 'N: Agora não', onPress: () => record({ pressed: 'nao' }) }),
    ),
    Input
      ? h(Input, {
          key: 'colar', label: 'Cole o texto de teste e aperte Enter: ',
          onSubmit: (v: string) => record({ submitted: true, chars: v.length, matchesMarker: v.trim() === PASTE_MARKER }),
        })
      : h(Text, null, '(esta superfície não tem campo de texto)'),
    h(Text, null, `último: ${last}`),
    h(Button, { key: 'fechar', hotkey: 'f', label: 'F: Fechar', onPress: () => { void $.ui.close({ id: PANE_ID }); } }),
  )) as RenderElement;
}
