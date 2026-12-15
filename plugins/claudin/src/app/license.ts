// Licença: a trava, activate, deactivate, license e a revalidação (docs/10; docs/14, seção 3.1).
// Não há versão gratuita: sem licença ativa, o /claudin não lê o histórico, não grava e não chama a IA.
// A chave nunca aparece em texto devolvido, aviso, registro ou pedido ao modelo: só em license.json e no pedido ao fornecedor.
import type { Host } from '../host/types';
import type { LicenseFile, LicenseState } from '../license/types';
import { activatedFile, cleanKey, licenseState, revalidatedFile } from '../license/state';
import { LICENSE_PROVIDER, PURCHASE_URL } from '../license/product';
import { sendLicenseRequest } from '../io/license-http';
import { loadLicense, removeLicense, saveLicense } from '../io/license-file';
import type { ProductPaths } from '../io/paths';
import type { Messages } from '../report/messages/index';
import { fill, formatDay } from '../util/format';
import type { Locale } from '../model/locale';
import type { Settings } from '../model/settings';
import { openActivate } from './panel';

/** Estado da licença agora. Arquivo ilegível vale como ausente. */
export async function currentLicense($: Host, paths: ProductPaths, now: number): Promise<{ file: LicenseFile | null; state: LicenseState }> {
  const file = await loadLicense($, paths);
  return { file, state: licenseState(file, now, LICENSE_PROVIDER.id) };
}

/** A mensagem de quem está sem licença ou teve a licença cancelada (docs/10, seção 4). */
export function noLicenseText(M: Messages, state: LicenseState): string {
  if (state.state === 'invalid') return M['license.revoked'];
  return PURCHASE_URL ? fill(M['license.none'], { purchaseUrl: PURCHASE_URL }) : M['license.noneNoUrl'];
}

/** /claudin activate [chave]. Sem chave: o painel com o campo, ou a explicação de como passar a chave. */
export async function activateCommand(
  $: Host, paths: ProductPaths, M: Messages, rawKey: string | null, screen: { interactive: boolean; canAsk: boolean }, now: number,
  panel: { settings: Settings; suggested: Locale },
): Promise<string> {
  if (rawKey !== null) return (await activateKey($, paths, M, rawKey, now)).text;
  if (!screen.canAsk) return M['license.needKey'];
  if (await openActivate($, paths, panel.settings, panel.suggested, null, false)) return M['license.paneReply'];
  if (!screen.interactive) return M['license.needKey'];
  return `${M['license.paneFailed']}\n${M['license.needKey']}`;
}

/** Ativa com a chave dada. Só grava license.json quando o fornecedor aceita. `isActive`: a licença vale ao fim. */
export async function activateKey($: Host, paths: ProductPaths, M: Messages, rawKey: string, now: number): Promise<{ text: string; isActive: boolean }> {
  const fail = (text: string) => ({ text, isActive: false });
  const key = cleanKey(rawKey);
  if (key === null) return fail(M['license.notFound']);
  const { file, state } = await currentLicense($, paths, now);
  if (state.isLicensed && file?.key === key) return { text: M['license.alreadyActive'], isActive: true };
  // A mesma instalação mantém o mesmo identificador: reativar não ocupa outra máquina.
  const instanceId = file?.instanceId ?? crypto.randomUUID();
  const provider = LICENSE_PROVIDER;
  const answer = provider.parseActivate(await sendLicenseRequest($, provider, provider.buildActivate(key, instanceId)));
  switch (answer.kind) {
    case 'valid':
      await saveLicense($, paths, activatedFile(provider.id, key, instanceId, answer, now));
      return { text: M['license.activated'], isActive: true };
    case 'unreachable':
      return fail(M['license.offline']);
    case 'wrong-product':
      return fail(M['license.wrongProduct']);
    case 'limit-reached':
      return fail(answer.activationsLimit === 1 ? M['license.limit.one'] : fill(M['license.limit'], { n: answer.activationsLimit }));
    case 'revoked':
      return fail(M['license.revoked']);
    case 'not-found':
      return fail(M['license.notFound']);
  }
}

/** /claudin deactivate: libera esta máquina. Sem conexão, nada muda. */
export async function deactivateCommand($: Host, paths: ProductPaths, M: Messages): Promise<string> {
  const file = await loadLicense($, paths);
  if (!file || file.provider !== LICENSE_PROVIDER.id) return M['license.deactivateNone'];
  const provider = LICENSE_PROVIDER;
  const answer = provider.parseDeactivate(await sendLicenseRequest($, provider, provider.buildDeactivate(file)));
  if (answer.kind === 'unreachable') return M['license.offline'];
  // Liberada, cancelada ou desconhecida pelo fornecedor: esta máquina deixa de ter a licença.
  await removeLicense($, paths);
  return M['license.deactivated'];
}

/** /claudin license: o estado, com a chave mascarada. */
export async function licenseCommand($: Host, paths: ProductPaths, M: Messages, locale: Locale, now: number): Promise<string> {
  const { file, state } = await currentLicense($, paths, now);
  if (!file || !state.isLicensed) return noLicenseText(M, state);
  const date = formatDay(file.lastValidatedAt.slice(0, 10), locale);
  return fill(M[state.state === 'grace' ? 'license.status.grace' : 'license.status.active'], { key: state.maskedKey ?? '', date });
}

/**
 * Revalidação, no máximo uma vez a cada 30 dias, depois que o relatório já foi gravado e aberto.
 * Sem conexão: `grace`, sem prazo. Nada é mostrado; o próximo /claudin lê o resultado.
 */
export async function revalidateIfDue($: Host, paths: ProductPaths, now: number): Promise<void> {
  try {
    const { file, state } = await currentLicense($, paths, now);
    if (!file || !state.isLicensed || !state.shouldRevalidate) return;
    const provider = LICENSE_PROVIDER;
    const answer = provider.parseValidate(await sendLicenseRequest($, provider, provider.buildValidate(file)));
    await saveLicense($, paths, revalidatedFile(file, answer, now));
  } catch {
    // a revalidação nunca atrapalha o relatório nem rebaixa a licença
  }
}
