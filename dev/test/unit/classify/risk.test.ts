import { describe, expect, test } from 'vitest';
import { classifyShellLine } from '../../../../plugins/claudin/src/classify/shell';

const risk = (line: string) => {
  const r = { destructive: false, remote: 'none' as string, sendsData: false, databaseChange: false };
  for (const c of classifyShellLine(line)) {
    r.destructive ||= c.risk.destructive;
    r.sendsData ||= c.risk.sendsData;
    r.databaseChange ||= c.risk.databaseChange;
    if (c.risk.remote !== 'none') r.remote = c.risk.remote;
  }
  return r;
};

describe('destrutivo (docs/04, seção 6.3)', () => {
  test.each([
    'rm -r pasta', 'rm -R pasta', 'rm -rf pasta', 'rm -fr pasta', 'git reset --hard HEAD~1', 'git clean -fd', 'git push --force', 'git push -f origin x',
    'git push --force-with-lease', 'git branch -D x', 'git checkout -- .', 'git restore .', 'dd if=/dev/zero of=x', 'mkfs.ext4 /dev/x', 'chmod -R 777 .',
    'docker system prune -a', 'docker volume rm v', 'supabase db reset', 'terraform destroy', 'kubectl delete pod x',
    'psql -c "DROP TABLE x"', 'psql -c "TRUNCATE x"', 'psql -c "DELETE FROM x"',
  ])('%s', (line) => {
    expect(risk(line).destructive).toBe(true);
  });
  test.each(['rm a.txt', 'git reset HEAD a', 'git push', 'git branch -d x', 'psql -c "DELETE FROM x WHERE id = 1"', 'chmod 777 a', 'docker ps'])('não: %s', (line) => {
    expect(risk(line).destructive).toBe(false);
  });
});

describe('remoto', () => {
  test.each([
    ['ssh host "sudo systemctl restart nginx"', 'change'], ['ssh host rm -rf /tmp/x', 'change'], ['ssh host "docker compose up -d"', 'change'], ['ssh host "echo x > /etc/y"', 'change'],
    ['ssh host "tail -n 50 /var/log/x"', 'read'], ['ssh host uptime', 'read'], ['ssh host', 'unknown'], ['ssh host ./algo', 'unknown'],
    ['scp a.txt host:/srv/', 'change'], ['scp host:/srv/a.txt .', 'read'], ['rsync -a dist/ u@host:/srv', 'change'],
    ['psql -h db.example.com -c "UPDATE x SET y = 1"', 'change'], ['psql -h db.example.com -c "SELECT 1"', 'read'],
    ['kubectl apply -f x.yaml', 'change'], ['kubectl scale deploy x --replicas 2', 'change'], ['kubectl get pods', 'read'], ['kubectl logs x', 'read'],
    ['aws s3 cp a s3://b', 'change'], ['gcloud run deploy x', 'change'], ['aws s3 ls', 'read'], ['aws sts get-caller-identity', 'read'],
    ['terraform apply', 'change'],
  ])('%s → %s', (line, want) => {
    expect(risk(line).remote).toBe(want);
  });
  test('local não é remoto', () => {
    expect(risk('psql -h localhost -c "DROP TABLE x"').remote).toBe('none');
    expect(risk('git status').remote).toBe('none');
  });
});

describe('envio de dados (S5)', () => {
  test.each(['curl -d a=1 https://x', 'curl --data-raw x https://x', 'curl -F f=@a https://x', 'curl -X POST https://x', 'curl --request PUT https://x', 'curl -XDELETE https://x',
    'curl --json {} https://x', 'curl -T a https://x', 'wget --post-data=a https://x', 'http POST x a=1', 'http x a=1'])('%s', (line) => {
    expect(risk(line).sendsData).toBe(true);
  });
  test.each(['curl https://x', 'curl -s -o out https://x', 'wget https://x', 'http GET x'])('não: %s', (line) => {
    expect(risk(line).sendsData).toBe(false);
  });
});

describe('mudança estrutural em banco', () => {
  test.each(['supabase db push', 'supabase db reset', 'supabase migration up', 'npx prisma migrate deploy', 'prisma migrate reset', 'prisma db push', 'drizzle-kit push',
    'drizzle-kit migrate', 'knex migrate:latest', 'rails db:migrate', 'alembic upgrade head', 'python manage.py migrate', 'psql -c "ALTER TABLE x ADD y int"',
    'psql -c "CREATE TABLE x (a int)"', "psql <<'SQL'\nDROP TABLE x;\nSQL"])('%s', (line) => {
    expect(risk(line).databaseChange).toBe(true);
  });
  test.each(['prisma generate', 'psql -c "SELECT 1"', 'psql -c "INSERT INTO x VALUES (1)"'])('não: %s', (line) => {
    expect(risk(line).databaseChange).toBe(false);
  });
});
