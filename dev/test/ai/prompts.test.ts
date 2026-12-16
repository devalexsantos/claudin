// AI instructions are code with tests (docs/12, section 6): each one is compared with a stored text, and
// changing the text without bumping LABEL_VERSION makes this test fail. To update on purpose: npx vitest -u.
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

describe('stored instructions', () => {
  for (const [name, text] of Object.entries(texts)) {
    test(name, async () => { await expect(text).toMatchFileSnapshot(`../golden/prompts/${name}.txt`); });
  }
  test('variable parts, with made-up data', async () => {
    const dyn = [
      labelsDynamic([{ sessionId: 's1', projectLabel: 'A', total: 30, items: ['crie a tela', 'mude a cor'] }], new Map([['A', ['login', 'cobrança']]])),
      rulesDynamic([{ id: 1, text: 'responda em português' }, { id: 2, text: 'rode os testes' }]),
      translateDynamic(['The user fixed the login.', 'Make it work on mobile']),
    ].join('\n=====\n');
    await expect(dyn).toMatchFileSnapshot('../golden/prompts/dynamic.txt');
  });
  test('changing an instruction bumps LABEL_VERSION', () => {
    const hash = createHash('sha256').update(Object.entries(texts).map(([k, v]) => `${k}\n${v}`).join('\n\n')).digest('hex').slice(0, 16);
    // If this test fails: the instruction changed. Bump LABEL_VERSION in src/ai/prompts/version.ts and change the line below.
    expect({ version: LABEL_VERSION, hash }).toEqual({ version: 2, hash: '0472f89da240db32' });
  });
  test('the week reading forbids numbers not given in the request and asks for the report language', () => {
    expect(weekStatic('pt-BR')).toContain('Não acrescente número nenhum.');
    expect(weekStatic('en')).toContain('em inglês');
    expect(weekStatic('pt-BR')).toContain('em português do Brasil');
  });
});
