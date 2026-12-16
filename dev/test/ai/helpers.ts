// Helpers for the AI analysis tests.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureHome, NOW, BRT } from '../unit/helpers';
import { runNode } from '../../node-host/run';
import type { NodeRunOptions } from '../../node-host/run';
import { createFakeModel } from '../../node-host/fake-model';
import type { FakeModel, FakeModelOptions } from '../../node-host/fake-model';

/** Writes settings.json with the language and the AI block. */
export function writeAiSettings(home: string, ai: Record<string, unknown>, extra: Record<string, unknown> = {}): void {
  const dir = join(home, '.claudin');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'settings.json');
  const old = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>) : {};
  writeFileSync(path, JSON.stringify({ schemaVersion: 1, language: 'pt-BR', openReport: false, defaultScope: 'global', defaultPeriod: '7d', ...old, ...extra, ai: { ...((old['ai'] as object) ?? {}), ...ai } }));
}

export function aiHome(consent: 'granted' | 'declined' | null = 'granted', ai: Record<string, unknown> = {}): string {
  const home = fixtureHome('ai-prompts');
  writeAiSettings(home, { consent, ...ai });
  return home;
}

export async function runAi(home: string, model: FakeModel, extra: Partial<NodeRunOptions> = {}) {
  return runNode({ home, now: NOW, utcOffsetMinutes: BRT, quiet: true, model, args: 'global', ...extra });
}

export function fake(opts: FakeModelOptions = {}): FakeModel {
  return createFakeModel(opts);
}
