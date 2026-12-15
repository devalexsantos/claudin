// Licença (docs/10, seção 11). Não há versão gratuita: sem licença, nada é lido, gravado nem pedido à IA.
import { describe, expect, test } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW, BRT } from './helpers';
import { runNode } from '../../node-host/run';
import { createHost } from '../../node-host/shim';
import { createFakeModel } from '../../node-host/fake-model';
import { generateFull } from '../../../plugins/claudin/src/app/generate';
import type { Host } from '../../../plugins/claudin/src/host/types';
import { cleanKey, licenseState, maskKey, parseLicenseFile, REVALIDATE_MS, revalidatedFile, typedSecret } from '../../../plugins/claudin/src/license/state';
import { STUB_PROVIDER, STUB_TEST_KEY, parseStubAnswer } from '../../../plugins/claudin/src/license/providers/stub';
import { LICENSE_PROVIDER, PRODUCT_ID } from '../../../plugins/claudin/src/license/product';
import type { LicenseFile, LicenseProvider } from '../../../plugins/claudin/src/license/types';
import { ForbiddenAddressError, LICENSE_TIMEOUT_MS, isAllowedLicenseUrl, sendLicenseRequest } from '../../../plugins/claudin/src/io/license-http';

const DAY = 24 * 60 * 60 * 1000;
const iso = (t: number) => new Date(t).toISOString();

function fileWith(over: Partial<LicenseFile> = {}): LicenseFile {
  return { schemaVersion: 1, provider: 'stub', key: STUB_TEST_KEY, instanceId: 'i-1', activationId: 'a-1', activatedAt: iso(NOW - DAY), lastValidatedAt: iso(NOW - DAY), lastAnswer: 'valid', ...over };
}

const base = { now: NOW, utcOffsetMinutes: BRT, quiet: true } as const;
const licenseOf = (home: string) => join(home, '.claudin', 'license.json');
const readLicense = (home: string) => JSON.parse(readFileSync(licenseOf(home), 'utf8')) as LicenseFile;

describe('estado da licença (puro)', () => {
  test('sem arquivo: none, não libera', () => {
    expect(licenseState(null, NOW, 'stub')).toEqual({ isLicensed: false, state: 'none', shouldRevalidate: false, maskedKey: null });
  });
  test('valid: active; unknown: grace, sem prazo; revoked: invalid', () => {
    expect(licenseState(fileWith(), NOW, 'stub')).toMatchObject({ isLicensed: true, state: 'active', shouldRevalidate: false, maskedKey: 'XXXX…0000' });
    expect(licenseState(fileWith({ lastAnswer: 'unknown', lastValidatedAt: iso(NOW - 5 * 365 * DAY) }), NOW, 'stub')).toMatchObject({ isLicensed: true, state: 'grace', shouldRevalidate: true });
    expect(licenseState(fileWith({ lastAnswer: 'revoked' }), NOW, 'stub')).toMatchObject({ isLicensed: false, state: 'invalid' });
  });
  test('revalidar só depois de 30 dias', () => {
    expect(licenseState(fileWith({ lastValidatedAt: iso(NOW - REVALIDATE_MS + 1000) }), NOW, 'stub').shouldRevalidate).toBe(false);
    expect(licenseState(fileWith({ lastValidatedAt: iso(NOW - REVALIDATE_MS) }), NOW, 'stub').shouldRevalidate).toBe(true);
  });
  test('arquivo de outro fornecedor vale como ausente (a ativação de teste não vale numa versão sem o fornecedor de teste)', () => {
    expect(licenseState(fileWith({ provider: 'platform-x' }), NOW, 'stub').state).toBe('none');
  });
  test('arquivo corrompido ou fora do contrato: ausente, sem erro', () => {
    expect(parseLicenseFile(null)).toBeNull();
    expect(parseLicenseFile('texto')).toBeNull();
    expect(parseLicenseFile({ ...fileWith(), schemaVersion: 2 })).toBeNull();
    expect(parseLicenseFile({ ...fileWith(), lastAnswer: 'talvez' })).toBeNull();
    expect(parseLicenseFile({ ...fileWith(), key: 'com espaço' })).toBeNull();
    expect(parseLicenseFile({ ...fileWith(), activatedAt: 'ontem' })).toBeNull();
    expect(parseLicenseFile(JSON.parse(JSON.stringify(fileWith())))).toEqual(fileWith());
  });
  test('sem conexão uma e dez vezes seguidas: continua valendo (grace); só resposta explícita rebaixa', () => {
    let f = fileWith();
    for (let i = 0; i < 10; i++) {
      f = revalidatedFile(f, { kind: 'unreachable' }, NOW + i * 31 * DAY);
      expect(licenseState(f, NOW + i * 31 * DAY, 'stub')).toMatchObject({ isLicensed: true, state: 'grace' });
    }
    expect(licenseState(revalidatedFile(f, { kind: 'valid', activationId: null, activationsUsed: 1, activationsLimit: 3 }, NOW), NOW, 'stub').state).toBe('active');
    for (const kind of ['revoked', 'not-found', 'wrong-product'] as const) expect(licenseState(revalidatedFile(f, { kind }, NOW), NOW, 'stub').state).toBe('invalid');
    expect(licenseState(revalidatedFile(f, { kind: 'limit-reached', activationsLimit: 3 }, NOW), NOW, 'stub').isLicensed).toBe(true);
  });
  test('chave: limpa, mascarada e o campo do painel com `*`', () => {
    expect(cleanKey('  ABC-123 \n')).toBe('ABC-123');
    expect(cleanKey('a b')).toBeNull();
    expect(cleanKey('')).toBeNull();
    expect(maskKey('ABCD-EFGH-1234')).toBe('XXXX…1234');
    let s = '';
    s = typedSecret(s, 'ABC');
    s = typedSecret(s, '***D');
    expect(s).toBe('ABCD');
    expect(typedSecret(s, '**')).toBe('AB');
    expect(typedSecret(s, 'XYZ')).toBe('XYZ');
  });
});

describe('fornecedor de teste e rede', () => {
  test('o fornecedor em uso, até a D6, é o de teste, que responde sem rede', () => {
    expect(LICENSE_PROVIDER.id).toBe('stub');
    expect(typeof STUB_PROVIDER.local).toBe('function');
    expect(STUB_PROVIDER.host.endsWith('.invalid')).toBe(true);
  });
  test('corpo do pedido: só os três campos (chave, identificador da instalação, produto)', () => {
    const f = fileWith();
    for (const req of [STUB_PROVIDER.buildActivate(STUB_TEST_KEY, 'i-1'), STUB_PROVIDER.buildValidate(f), STUB_PROVIDER.buildDeactivate(f)]) {
      expect(Object.keys(JSON.parse(req.body ?? '{}') as object).sort()).toEqual(['instance_id', 'license_key', 'product_id']);
      expect(Object.keys(req.headers)).toEqual(['content-type']);
      expect(req.url.startsWith(`https://${STUB_PROVIDER.host}/`)).toBe(true);
    }
  });
  test('o produto da resposta é sempre conferido: chave de outro produto não libera', () => {
    expect(parseStubAnswer({ status: 200, text: JSON.stringify({ status: 'valid', product_id: 'outro' }) }, PRODUCT_ID)).toEqual({ kind: 'wrong-product' });
    expect(parseStubAnswer({ status: 200, text: JSON.stringify({ status: 'valid' }) }, PRODUCT_ID)).toEqual({ kind: 'wrong-product' });
    expect(parseStubAnswer({ status: 200, text: 'não é JSON' }, PRODUCT_ID)).toEqual({ kind: 'unreachable' });
    expect(parseStubAnswer({ status: 503, text: '{}' }, PRODUCT_ID)).toEqual({ kind: 'unreachable' });
    expect(parseStubAnswer(null, PRODUCT_ID)).toEqual({ kind: 'unreachable' });
  });

  const { local: _local, ...withoutLocal } = STUB_PROVIDER;
  const netProvider: LicenseProvider = { ...withoutLocal, id: 'net', host: 'licencas.example.com' };
  function netHost(answer: () => Promise<{ status: number; ok: boolean; text: string }>) {
    const host = createHost({ env: {}, writableRoot: '/nada' }) as Host;
    const calls: { url: string; init: unknown }[] = [];
    host.http.fetch = async (url, init) => { calls.push({ url, init }); return answer(); };
    return { host, calls };
  }
  test('endereço fora do permitido: recusado antes de chamar a rede', async () => {
    const { host, calls } = netHost(async () => ({ status: 200, ok: true, text: '{}' }));
    for (const url of ['https://outro.example.com/activate', 'http://licencas.example.com/activate', 'https://licencas.example.com.evil.com/x', 'https://licencas.example.com@evil.com/x', 'https://licencas.example.com:8443/x']) {
      await expect(sendLicenseRequest(host, netProvider, { url, method: 'POST', headers: {}, body: null })).rejects.toBeInstanceOf(ForbiddenAddressError);
    }
    expect(calls).toEqual([]);
    expect(isAllowedLicenseUrl('https://licencas.example.com/activate', 'licencas.example.com')).toBe(true);
  });
  test('pedido de verdade: 10 segundos, sem seguir redirecionamento; erro, 3xx e 5xx viram "sem resposta"', async () => {
    const ok = netHost(async () => ({ status: 200, ok: true, text: '{"a":1}' }));
    const req = { url: 'https://licencas.example.com/activate', method: 'POST' as const, headers: { 'content-type': 'application/json' }, body: '{"license_key":"K-1234"}' };
    expect(await sendLicenseRequest(ok.host, netProvider, req)).toEqual({ status: 200, text: '{"a":1}' });
    expect(ok.calls[0]?.init).toMatchObject({ method: 'POST', timeoutMs: LICENSE_TIMEOUT_MS, redirect: 'manual', body: req.body });
    for (const status of [302, 500, 503]) expect(await sendLicenseRequest(netHost(async () => ({ status, ok: false, text: '' })).host, netProvider, req)).toBeNull();
    expect(await sendLicenseRequest(netHost(async () => { throw new Error('sem rede'); }).host, netProvider, req)).toBeNull();
    expect(await sendLicenseRequest(netHost(async () => ({ status: 404, ok: false, text: '{}' })).host, netProvider, req)).toEqual({ status: 404, text: '{}' });
  });
});

describe('comandos da licença (substituto em Node)', () => {
  test('ativação aceita: license.json gravado e o relatório sai em seguida', async () => {
    const home = fixtureHome('single');
    const r = await runNode({ ...base, home, license: null, args: `activate ${STUB_TEST_KEY}` });
    expect(r.text).toBe('Licença ativa nesta máquina. Rode /claudin para ver o relatório completo.');
    expect(r.writes).toEqual([licenseOf(home)]);
    const f = readLicense(home);
    expect(f).toMatchObject({ schemaVersion: 1, provider: 'stub', key: STUB_TEST_KEY, lastAnswer: 'valid', activatedAt: iso(NOW) });
    expect(f.instanceId).toMatch(/^[0-9a-f-]{36}$/);
    const report = await runNode({ ...base, home });
    expect(report.bundle).not.toBeNull();
    expect((await runNode({ ...base, home, args: `activate ${STUB_TEST_KEY}` })).text).toMatch(/^A licença já está ativa/);
  });
  test('chave de outro produto, desconhecida, no limite ou sem conexão: mensagem certa e nada gravado', async () => {
    const cases: [string, RegExp][] = [
      ['CLAUDIN-TESTE-OUTRO', /^Essa chave é de outro produto\.$/],
      ['QUALQUER-OUTRA-1', /^Não reconheci essa chave/],
      ['CLAUDIN-TESTE-LIMITE', /^Essa chave já está em uso em 3 máquinas\./],
      ['CLAUDIN-TESTE-SEM-REDE', /^Não consegui falar com o serviço de licença agora\..*Seus dados não foram enviados\.$/],
      ['CLAUDIN-TESTE-CANCELADA', /^Essa licença foi cancelada\./],
    ];
    for (const [key, msg] of cases) {
      const home = fixtureHome('empty');
      const r = await runNode({ ...base, home, license: null, args: `activate ${key}` });
      expect(r.text, key).toMatch(msg);
      expect(r.writes, key).toEqual([]);
      expect(existsSync(licenseOf(home)), key).toBe(false);
    }
  });
  test('activate sem chave fora da conversa: explica como passar a chave; nada gravado', async () => {
    const home = fixtureHome('empty');
    const r = await runNode({ ...base, home, license: null, args: 'activate' });
    expect(r.text).toMatch(/^Para ativar aqui, digite \/claudin activate seguido da chave\./);
    expect(r.writes).toEqual([]);
  });
  test('license: estado com a chave mascarada; deactivate libera a máquina', async () => {
    const home = fixtureHome('empty');
    const st = await runNode({ ...base, home, args: 'license' });
    expect(st.text).toMatch(/^Licença ativa nesta máquina · chave XXXX…0000 · conferida com o serviço de licença em \d{2}\/\d{2}\/\d{4}\.$/);
    expect(st.text).not.toContain(STUB_TEST_KEY);
    const off = await runNode({ ...base, home, args: 'deactivate' });
    expect(off.text).toMatch(/^Licença desativada nesta máquina\./);
    expect(existsSync(licenseOf(home))).toBe(false);
    expect((await runNode({ ...base, home, license: null, args: 'deactivate' })).text).toBe('Não há licença ativa nesta máquina.');
    expect((await runNode({ ...base, home, license: null, args: 'license' })).text).toMatch(/^O ClaudIn precisa de uma licença/);
  });
  test('deactivate sem conexão: nada muda', async () => {
    const home = fixtureHome('empty');
    const json = JSON.stringify({ ...fileWith(), key: 'CLAUDIN-TESTE-SEM-REDE' });
    const r = await runNode({ ...base, home, license: json, args: 'deactivate' });
    expect(r.text).toMatch(/^Não consegui falar com o serviço de licença/);
    expect(readFileSync(licenseOf(home), 'utf8')).toBe(json);
  });
  test('em inglês', async () => {
    const home = fixtureHome('empty');
    expect((await runNode({ ...base, home, license: null, locale: 'en', args: 'global' })).text).toMatch(/^ClaudIn needs a license to create your report\./);
    expect((await runNode({ ...base, home, license: null, locale: 'en', args: `activate ${STUB_TEST_KEY}` })).text).toBe('License active on this computer. Run /claudin to see the full report.');
  });
});

describe('revalidação', () => {
  test('passados 30 dias, depois do relatório: valid continua ativa; sem conexão vira grace e o relatório segue, uma e dez vezes', async () => {
    const home = fixtureHome('single');
    const old = iso(NOW - 40 * DAY);
    await runNode({ ...base, home, license: JSON.stringify(fileWith({ lastValidatedAt: old })) });
    expect(readLicense(home)).toMatchObject({ lastAnswer: 'valid', lastValidatedAt: iso(NOW) });

    const off = fixtureHome('single');
    let now = NOW;
    await runNode({ ...base, home: off, now, license: JSON.stringify(fileWith({ key: 'CLAUDIN-TESTE-SEM-REDE', lastValidatedAt: old })) });
    expect(readLicense(off)).toMatchObject({ lastAnswer: 'unknown', lastValidatedAt: iso(now) });
    for (let i = 0; i < 10; i++) {
      now += 31 * DAY;
      const r = await runNode({ ...base, home: off, now });
      expect(r.bundle, `vez ${i + 1}`).not.toBeNull();
      expect(readLicense(off).lastAnswer).toBe('unknown');
    }
  });
  test('cancelada numa revalidação: o relatório daquele dia sai; o seguinte não lê nada e o último relatório fica', async () => {
    const home = fixtureHome('single');
    const first = await runNode({ ...base, home, license: JSON.stringify(fileWith({ key: 'CLAUDIN-TESTE-CANCELADA', lastValidatedAt: iso(NOW - 40 * DAY) })) });
    expect(first.bundle).not.toBeNull();
    expect(readLicense(home).lastAnswer).toBe('revoked');
    const report = readFileSync(join(home, '.claudin', 'report.html'), 'utf8');
    const next = await runNode({ ...base, home });
    expect(next.text).toBe('Essa licença foi cancelada. O ClaudIn parou de gerar o relatório nesta máquina. O último relatório continua no seu computador.');
    expect(next.writes).toEqual([]);
    expect(readFileSync(join(home, '.claudin', 'report.html'), 'utf8')).toBe(report);
  });
  test('ainda no prazo: nenhum pedido ao fornecedor', async () => {
    const home = fixtureHome('single');
    const json = JSON.stringify(fileWith({ key: 'CLAUDIN-TESTE-CANCELADA', lastValidatedAt: iso(NOW - 29 * DAY) }));
    await runNode({ ...base, home, license: json });
    expect(readFileSync(licenseOf(home), 'utf8')).toBe(json);
  });
});

describe('sem licença: nada é lido, gravado, aberto nem pedido à IA', () => {
  function recordingHost(home: string, license: string | null) {
    const dataDir = join(home, '.claudin');
    if (license !== null) { mkdirSync(dataDir, { recursive: true }); writeFileSync(join(dataDir, 'license.json'), license); }
    const model = createFakeModel();
    const host = createHost({ env: { HOME: home, CLAUDIN_HOME: dataDir }, writableRoot: dataDir, now: () => NOW, log: () => undefined, model: (req) => model.complete(req) }) as Host & { writes: string[] };
    const seen: string[] = [];
    const fs = host.fs;
    host.fs = {
      ...fs,
      exists: async (p) => { seen.push(`exists ${p}`); return fs.exists(p); },
      stat: async (p) => { seen.push(`stat ${p}`); return fs.stat(p); },
      list: async (p) => { seen.push(`list ${p}`); return fs.list(p); },
      read: async (p, r) => { seen.push(`read ${p}`); return fs.read(p, r); },
    };
    let opened = 0;
    host.ui.open = async () => { opened += 1; return { isPlaced: true }; };
    host.http.fetch = async () => { throw new Error('rede no teste'); };
    return { host, seen, model, opened: () => opened };
  }
  const settingsJson = JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: true, defaultScope: 'global', defaultPeriod: '7d', ai: { consent: 'granted', tier: 'fast', disabled: [], decidedAt: iso(NOW) } });

  for (const [label, license] of [['sem arquivo', null], ['cancelada', JSON.stringify(fileWith({ lastAnswer: 'revoked' }))], ['corrompido', '{ não é json']] as const) {
    test(`${label}: só a mensagem de compra e ativação`, async () => {
      // Uma pasta para todos os comandos: nada pode ser gravado nela, e o teste confere isso a cada comando.
      const home = fixtureHome('single');
      mkdirSync(join(home, '.claudin'), { recursive: true });
      writeFileSync(join(home, '.claudin', 'settings.json'), settingsJson);
      for (const interactive of [false, true]) {
        for (const args of ['', 'global', 'project', 'period 2026-12-01 2026-12-10', 'anon', 'done 1', 'ai on', 'ai off', 'hide H1', 'config', 'period ontem hoje']) {
          const r = recordingHost(home, license);
          const out = await generateFull(r.host, { args, surface: 'node', isInteractive: interactive, dev: { runAll: !interactive, open: false, locale: 'pt-BR', projectRoots: [home] } });
          const what = `${label} · ${interactive ? 'interativo' : 'claude -p'} · "${args}"`;
          expect(out.bundle, what).toBeNull();
          expect(out.text, what).toMatch(label === 'cancelada' ? /^Essa licença foi cancelada\./ : /^O ClaudIn precisa de uma licença/);
          expect(r.seen.filter((s) => s.includes('/.claude/')), what).toEqual([]);
          expect(r.host.writes, what).toEqual([]);
          expect(r.model.calls.length, what).toBe(0);
          expect(r.opened(), what).toBe(0);
        }
      }
    });
  }
  test('sem licença, funcionam: help, license, activate e ai delete', async () => {
    const home = fixtureHome('single');
    const r = recordingHost(home, null);
    const run = (args: string) => generateFull(r.host, { args, surface: 'node', isInteractive: false, dev: { open: false, locale: 'pt-BR' } });
    expect((await run('help')).text).toMatch(/^Comandos do ClaudIn:[\s\S]*\/claudin activate/);
    expect((await run('license')).text).toMatch(/^O ClaudIn precisa de uma licença/);
    expect((await run('ai delete')).text).not.toMatch(/licença/);
    expect(r.seen.filter((s) => s.includes('/.claude/'))).toEqual([]);
    expect((await run(`activate ${STUB_TEST_KEY}`)).text).toMatch(/^Licença ativa nesta máquina/);
    expect(r.model.calls.length).toBe(0);
  });
});
