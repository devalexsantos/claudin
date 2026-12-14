// Instrução para a IA é código com teste (docs/12, seção 6): cada uma é comparada com um texto guardado, e
// mudar o texto sem subir LABEL_VERSION faz este teste falhar. Para atualizar de propósito: npx vitest -u.
import { describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { LABELS_SYSTEM, labelsStatic, labelsDynamic, RETRY_SUFFIX } from '../../../plugins/claudin/src/ai/prompts/labels';
import { WEEK_SYSTEM, weekStatic, WEEK_RETRY_SUFFIX } from '../../../plugins/claudin/src/ai/prompts/week';
import { RULES_SYSTEM, rulesStatic, rulesDynamic } from '../../../plugins/claudin/src/ai/prompts/rules';
import { TRANSLATE_SYSTEM, TRANSLATE_STATIC, translateDynamic } from '../../../plugins/claudin/src/ai/prompts/translate';
import { LABEL_VERSION } from '../../../plugins/claudin/src/ai/prompts/version';

const LOCALES = ['pt-BR', 'en'] as const;
const texts: Record<string, string> = {
  'labels.system': LABELS_SYSTEM,
  'labels.retry': RETRY_SUFFIX,
  'week.system': WEEK_SYSTEM,
  'week.retry': WEEK_RETRY_SUFFIX,
  'rules.system': RULES_SYSTEM,
  'translate.system': TRANSLATE_SYSTEM,
  'translate.static': TRANSLATE_STATIC,
};
for (const l of LOCALES) {
  texts[`labels.static.${l}`] = labelsStatic(l);
  texts[`week.static.${l}`] = weekStatic(l);
  texts[`rules.static.${l}`] = rulesStatic(l);
}

describe('instruções guardadas', () => {
  for (const [name, text] of Object.entries(texts)) {
    test(name, async () => { await expect(text).toMatchFileSnapshot(`../golden/prompts/${name}.txt`); });
  }
  test('partes variáveis, com dados inventados', async () => {
    const dyn = [
      labelsDynamic([{ sessionId: 's1', projectLabel: 'A', total: 30, items: ['crie a tela', 'mude a cor'] }], new Map([['A', ['login', 'cobrança']]])),
      rulesDynamic([{ id: 1, text: 'responda em português' }, { id: 2, text: 'rode os testes' }]),
      translateDynamic(['The user fixed the login.', 'Make it work on mobile']),
    ].join('\n=====\n');
    await expect(dyn).toMatchFileSnapshot('../golden/prompts/dynamic.txt');
  });
  test('mudar uma instrução sobe LABEL_VERSION', () => {
    const hash = createHash('sha256').update(Object.entries(texts).map(([k, v]) => `${k}\n${v}`).join('\n\n')).digest('hex').slice(0, 16);
    // Se este teste falhar: a instrução mudou. Suba LABEL_VERSION em src/ai/prompts/version.ts e troque a linha abaixo.
    expect({ version: LABEL_VERSION, hash }).toEqual({ version: 1, hash: 'c2936efd32d67e6c' });
  });
  test('a leitura da semana proíbe número que não veio no pedido e pede o idioma do relatório', () => {
    expect(weekStatic('pt-BR')).toContain('Não acrescente número nenhum.');
    expect(weekStatic('en')).toContain('em inglês');
    expect(weekStatic('pt-BR')).toContain('em português do Brasil');
  });
});
