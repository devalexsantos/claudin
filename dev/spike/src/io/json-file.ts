import type { EngineInterface } from 'claude-code';

export async function spikeDir($: EngineInterface): Promise<string> {
  const home = await $.env.get('HOME');
  return `${home}/.claudin/spike`;
}

export async function writeJson($: EngineInterface, path: string, value: unknown): Promise<void> {
  await $.fs.write(path, JSON.stringify(value, null, 2) + '\n');
}

export async function readJson($: EngineInterface, path: string): Promise<unknown> {
  try {
    return JSON.parse(await $.fs.read(path));
  } catch {
    return null;
  }
}
