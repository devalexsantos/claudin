// Projetos (docs/03, seção 4): pastas de trabalho agrupadas pelo repositório, com cópias de trabalho
// no mesmo projeto. Pura. O caminho fica em memória e em `~/.claudin/projects.json`; nunca no pacote.
import { folderName } from '../model/scope';
import { projectIdOf } from '../metrics/insights';

export interface ProjectGroup {
  id: string;
  /** Identidade: pasta que contém o diretório comum do git, ou a própria pasta sem git. */
  root: string;
  name: string;
  dirs: string[];
  hasGit: boolean;
}

/** Saída de `rev-parse --path-format=absolute --git-common-dir` → raiz do repositório. */
export function rootFromCommonDir(commonDir: string): string {
  const d = commonDir.trim().replace(/[\\/]+(?![\s\S])/, '');
  const m = /^([\s\S]+)[\\/]\.git(?![\s\S])/.exec(d);
  return m ? (m[1] as string) : d;
}

/**
 * Agrupa as pastas pela identidade. `identity` devolve a raiz do repositório, ou null sem git
 * (pasta que não existe mais ou que não é repositório): aí o projeto é a própria pasta.
 */
export function groupProjects(dirs: readonly string[], identity: ReadonlyMap<string, string | null>, names: Readonly<Record<string, string>> = {}): ProjectGroup[] {
  const byRoot = new Map<string, ProjectGroup>();
  for (const dir of [...new Set(dirs)].sort()) {
    if (dir === '') continue;
    const root = identity.get(dir) ?? null;
    const key = root ?? dir;
    let g = byRoot.get(key);
    if (!g) {
      const id = projectIdOf(key);
      g = { id, root: key, name: names[id] ?? folderName(key), dirs: [], hasGit: root !== null };
      byRoot.set(key, g);
    }
    g.dirs.push(dir);
  }
  return [...byRoot.values()].sort((a, b) => (a.root < b.root ? -1 : 1));
}
