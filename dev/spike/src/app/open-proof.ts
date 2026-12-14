import type { EngineInterface } from 'claude-code';
import { spikeDir } from '../io/json-file';

/** Abre um HTML inventado no navegador pelo abridor do sistema. */
export async function openProof($: EngineInterface): Promise<Record<string, unknown>> {
  const path = `${await spikeDir($)}/abrir-teste.html`;
  await $.fs.write(path, '<!doctype html><meta charset="utf-8"><title>ClaudIn · prova</title><h1>Se você está vendo isto, o abridor funcionou.</h1>\n');
  try {
    const r = await $.process.run(['xdg-open', path], { timeoutMs: 10000 });
    return { exitCode: r.exitCode, stderrChars: r.stderr.length, stderrHead: r.stderr.slice(0, 120) };
  } catch (err) {
    return { error: String(err).slice(0, 160) };
  }
}
