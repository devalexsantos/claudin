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

// Passo do painel: escolher na lista ou digitar a chave mascarada.
let step: 'choose' | 'key' = 'choose';
// A chave digitada fica só na memória; o que se grava é o tamanho e se bateu com o marcador.
let secret = '';

export function maskedInput(current: string, typed: string): string {
  const masked = '*'.repeat(current.length);
  if (typed.startsWith(masked)) return current + typed.slice(masked.length);
  if (/^[*]*(?![\s\S])/.test(typed)) return current.slice(0, typed.length);
  return typed.replace(/^[*]+/, '');
}

export function renderPane($: EngineInterface, e: { surface?: unknown; viewport?: unknown }): RenderElement {
  const els = $.ui.resolve(e as never) as unknown as Record<string, unknown>;
  const Box = els['Box'] as never;
  const Text = els['Text'] as never;
  const Button = els['Button'] as never;
  const Input = els['Input'] as never | undefined;
  const Select = els['Select'] as never | undefined;
  const surface = String(e.surface ?? '?');
  const vp = e.viewport as { columns?: number } | undefined;
  const record = (what: Record<string, unknown>) => {
    last = JSON.stringify(what);
    void $.fs.write(resultPath, JSON.stringify({ ...what, surface, columns: vp?.columns ?? null, at: Date.now() }) + '\n');
    $.ui.invalidate('ui.render');
  };
  const choose = Select
    ? h(Select, {
        key: 'escolha', label: 'Use as setas e aperte Enter: ', autoFocus: true,
        options: [
          { value: 'sim', label: 'Sim, pode usar a minha IA' },
          { value: 'nao', label: 'Agora não' },
          { value: 'chave', label: 'Colar a chave da licença' },
          { value: 'fechar', label: 'Fechar' },
        ],
        onSelect: (v: string) => {
          if (v === 'fechar') { void $.ui.close({ id: PANE_ID }); return; }
          if (v === 'chave') { step = 'key'; secret = ''; record({ selected: v }); return; }
          record({ selected: v });
        },
      })
    : h(Text, null, '(esta superfície não tem lista de escolha)');
  const key = Input
    ? h(Input, {
        key: 'chave', label: 'Chave: ', placeholder: 'cole e aperte Enter', autoFocus: true, submitLabel: 'enviar',
        value: '*'.repeat(secret.length),
        onInput: (v: string) => { secret = maskedInput(secret, v); $.ui.invalidate('ui.render'); },
        onSubmit: () => {
          const chars = secret.trim().length;
          const matchesMarker = secret.trim() === PASTE_MARKER;
          secret = ''; step = 'choose';
          record({ submitted: true, chars, matchesMarker });
        },
      })
    : h(Text, null, '(esta superfície não tem campo de texto)');
  return (h(Box, { flexDirection: 'column' },
    h(Text, null, 'Prova do painel do ClaudIn. Nada aqui é enviado a lugar nenhum.'),
    h(Text, { dimColor: true }, `superfície: ${surface} · colunas: ${vp?.columns ?? '?'}`),
    step === 'choose' ? choose : key,
    h(Text, null, `último: ${last}`),
    h(Button, { key: 'fechar', hotkey: 'f', label: 'F: Fechar', onPress: () => { void $.ui.close({ id: PANE_ID }); } }),
  )) as RenderElement;
}
