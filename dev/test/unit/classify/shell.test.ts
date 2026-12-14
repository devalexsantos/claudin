import { describe, expect, test } from 'vitest';
import { classifyShellLine, lineActivity, normalizeCommand, splitCommands } from '../../../../plugins/claudin/src/classify/shell';
import type { Activity } from '../../../../plugins/claudin/src/model/types';

const act = (line: string): Activity => lineActivity(classifyShellLine(line));
const progs = (line: string) => classifyShellLine(line).map((c) => c.program);

describe('separar comandos', () => {
  test('&&, ||, ;, |, & e quebra de linha', () => {
    expect(splitCommands('a 1 && b 2 || c; d | e & f\ng')).toEqual([['a', '1'], ['b', '2'], ['c'], ['d'], ['e'], ['f'], ['g']]);
  });
  test('separador dentro de aspas não separa', () => {
    expect(splitCommands(`git commit -m "a && b; c | d" && echo 'x;y'`)).toEqual([['git', 'commit', '-m', 'a && b; c | d'], ['echo', 'x;y']]);
  });
  test('aspas escapadas e $( ) não separam', () => {
    expect(splitCommands(`echo "a \\"b; c\\"" ; x $(a && b) y`)).toEqual([['echo', 'a "b; c"'], ['x', '$(a && b)', 'y']]);
  });
  test('redirecionamento 2>&1 não é separador', () => {
    expect(splitCommands('npm test 2>&1 | tail -5')).toEqual([['npm', 'test', '2>&1'], ['tail', '-5']]);
  });
  test('string vazia', () => {
    expect(splitCommands('')).toEqual([]);
  });
});

describe('normalizar', () => {
  test('atribuições e prefixos', () => {
    expect(normalizeCommand(['FOO=1', 'BAR=x', 'sudo', '-u', 'root', 'time', 'nohup', 'env', '/usr/bin/git', 'status'])).toEqual(['git', 'status']);
    expect(normalizeCommand(['timeout', '30', 'npm', 'test'])).toEqual(['npm', 'test']);
  });
  test('comandos ignorados', () => {
    for (const c of ['cd', 'echo', 'export', 'set', 'true', 'pwd', 'source']) expect(normalizeCommand([c, 'x'])).toBeNull();
  });
  test('executores de pacote mostram o pacote', () => {
    expect(normalizeCommand(['npx', '-y', 'vercel@latest', '--prod'])?.[0]).toBe('vercel');
    expect(normalizeCommand(['pnpm', 'dlx', 'prisma', 'migrate', 'deploy'])?.[0]).toBe('prisma');
    expect(normalizeCommand(['pnpm', 'exec', 'vitest'])?.[0]).toBe('vitest');
    expect(normalizeCommand(['yarn', 'dlx', 'eslint'])?.[0]).toBe('eslint');
    expect(normalizeCommand(['bunx', 'tsc'])?.[0]).toBe('tsc');
    expect(normalizeCommand(['uvx', 'ruff', 'check'])?.[0]).toBe('ruff');
  });
});

describe('atividade: uma linha por linha da tabela (docs/04, seção 6.2)', () => {
  const cases: [string, Activity][] = [
    // 1 publish
    ['git push origin main', 'publish'], ['gh pr create --fill', 'publish'], ['gh pr merge 12', 'publish'], ['gh release create v1', 'publish'],
    ['vercel --prod', 'publish'], ['vercel', 'publish'], ['npx vercel deploy', 'publish'], ['netlify deploy --prod', 'publish'], ['firebase deploy', 'publish'],
    ['fly deploy', 'publish'], ['railway up', 'publish'], ['wrangler deploy', 'publish'], ['wrangler publish', 'publish'], ['supabase db push', 'publish'],
    ['supabase functions deploy x', 'publish'], ['npm publish', 'publish'], ['docker push img', 'publish'], ['eas submit', 'publish'], ['eas update', 'publish'],
    // 2 remote
    ['ssh host uptime', 'remote'], ['scp a host:/b', 'remote'], ['sftp host', 'remote'], ['rsync -a dir/ user@host:/srv', 'remote'],
    ['psql -h db.example.com -c "select 1"', 'remote'], ['mysql --host=10.0.0.5', 'remote'], ['psql postgres://u@db.example.com/x', 'remote'],
    ['aws s3 ls', 'remote'], ['gcloud run deploy', 'remote'], ['az vm list', 'remote'], ['kubectl get pods', 'remote'], ['helm list', 'remote'],
    ['doctl apps list', 'remote'], ['heroku logs', 'remote'], ['supabase projects list', 'remote'], ['terraform apply', 'remote'], ['terraform destroy', 'remote'],
    // 3 web
    ['curl https://example.com', 'web'], ['wget https://example.com/x', 'web'], ['http GET example.com', 'web'], ['httpie example.com', 'web'],
    // 4 test-build
    ['npm test', 'test-build'], ['pnpm build', 'test-build'], ['yarn lint', 'test-build'], ['bun test', 'test-build'], ['npm run typecheck', 'test-build'], ['npm run check', 'test-build'],
    ['tsc --noEmit', 'test-build'], ['npx vitest run', 'test-build'], ['jest', 'test-build'], ['npx playwright test', 'test-build'], ['cypress run', 'test-build'],
    ['eslint .', 'test-build'], ['prettier --check .', 'test-build'], ['biome check', 'test-build'], ['pytest -q', 'test-build'], ['ruff check', 'test-build'], ['mypy src', 'test-build'],
    ['go test ./...', 'test-build'], ['go build', 'test-build'], ['go vet', 'test-build'], ['cargo test', 'test-build'], ['cargo build', 'test-build'], ['cargo check', 'test-build'],
    ['make', 'test-build'], ['gradle build', 'test-build'], ['mvn package', 'test-build'],
    ['docker build -t x .', 'test-build'], ['docker compose build', 'test-build'], ['vite build', 'test-build'], ['next build', 'test-build'], ['claude plugin test', 'test-build'],
    // 5 wait
    ['sleep 30', 'wait'], ['wait', 'wait'], ['watch ls', 'wait'], ['gh run watch', 'wait'], ['tail -f log.txt', 'wait'],
    // 6 browser
    ['playwright open https://x', 'browser'], ['puppeteer', 'browser'], ['chromium --headless', 'browser'], ['google-chrome', 'browser'], ['open https://example.com', 'browser'], ['start http://x', 'browser'],
    // 7 docs
    ['pandoc a.md -o a.pdf', 'docs'], ['pdftotext a.pdf', 'docs'], ['libreoffice --convert-to pdf a.docx', 'docs'], ['cat README.md', 'docs'], ['head notes.txt', 'docs'], ['less guide.rst', 'docs'],
    // 8 code
    ['git status', 'code'], ['ls -la', 'code'], ['cat src/a.ts', 'code'], ['grep -rn x src', 'code'], ['rg x', 'code'], ['find . -name x', 'code'], ['fd x', 'code'], ['sed -n 1p a', 'code'],
    ['awk 1 a', 'code'], ['wc -l a', 'code'], ['diff a b', 'code'], ['tree', 'code'], ['mkdir x', 'code'], ['cp a b', 'code'], ['mv a b', 'code'], ['touch a', 'code'], ['rm a', 'code'],
    ['chmod +x a', 'code'], ['npm install', 'code'], ['pnpm install', 'code'], ['yarn install', 'code'], ['bun install', 'code'], ['pip install x', 'code'], ['jq . a.json', 'code'],
    ['ps aux', 'code'], ['pkill -f vite', 'code'], ['date', 'code'], ['rsync -a a/ b/', 'code'], ['cd src', 'code'], ['echo oi', 'code'],
    // 9 script
    ['node a.js', 'script'], ['python a.py', 'script'], ['python3 -c "print(1)"', 'script'], ['bash run.sh', 'script'], ['sh -c x', 'script'], ['zsh x', 'script'],
    ['deno run a.ts', 'script'], ['bun a.ts', 'script'], ['ruby a.rb', 'script'], ['php a.php', 'script'], ["cat <<'EOF' > a.txt\nconteudo\nEOF", 'code'], ["python3 - <<'EOF'\nprint(1)\nEOF", 'script'],
    ['npm run dev', 'script'], ['docker compose up -d', 'script'], ['vite', 'script'], ['ffmpeg -i a b', 'script'], ['prisma generate', 'script'], ['./scripts/publicar-cliente.sh', 'script'],
    // 10 other
    ['programa-desconhecido --x', 'other'],
  ];
  test.each(cases)('%s → %s', (line, want) => {
    expect(act(line)).toBe(want);
  });

  test('vários comandos na linha: vence o de maior prioridade', () => {
    expect(act('npm test && git push')).toBe('publish');
    expect(act('cd app && npm run build')).toBe('test-build');
    expect(act('ls | grep x; sleep 5')).toBe('wait');
  });
});

describe('nome de programa guardado', () => {
  test('script local e programa desconhecido não guardam o nome', () => {
    expect(progs('./scripts/publicar-cliente-acme.sh --prod')).toEqual(['(script)']);
    expect(progs('cliente-acme-cli sync')).toEqual(['(outro)']);
    expect(progs('sudo ./deploy_acme.py')).toEqual(['(script)']);
    expect(progs('git status && npm test')).toEqual(['git', 'npm']);
  });

  test('a classificação não guarda nenhum argumento', () => {
    const out = JSON.stringify(classifyShellLine(`curl -X POST -d "token=SEGREDO-123" https://api.cliente.com/x && psql -h db.cliente.com -c "DROP TABLE pedidos"`));
    expect(out).not.toMatch(/SEGREDO|cliente|pedidos|POST|DROP/);
  });
});
