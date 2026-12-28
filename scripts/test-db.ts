// Runs every supabase/tests/database/*.test.sql file against the local database.
// Each file runs inside a transaction that is rolled back, so tests never leave data behind.
//   npm run test:db            all files
//   npm run test:db -- rule7   only files whose name contains "rule7"
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import pg from 'pg';

function dbUrl(): string {
  if (process.env.DB_URL) return process.env.DB_URL;
  const out = execSync('npx supabase status --output-format json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out).env.DB_URL;
}

async function main() {
  const dir = join(__dirname, '..', 'supabase', 'tests', 'database');
  const helpers = readFileSync(join(__dirname, '..', 'supabase', 'tests', 'helpers.sql'), 'utf8');
  const filter = process.argv[2];
  const files = readdirSync(dir).filter((f) => f.endsWith('.test.sql') && (!filter || f.includes(filter))).sort();
  const client = new pg.Client({ connectionString: dbUrl() });
  await client.connect();
  let passed = 0;
  let failed = 0;
  const failures: string[] = [];
  for (const file of files) {
    const body = readFileSync(join(dir, file), 'utf8');
    const sql = `begin;\n${helpers}\nselect * from no_plan();\n${body}\nselect * from finish();\n`;
    try {
      const res = await client.query(sql);
      const results = Array.isArray(res) ? res : [res];
      const lines: string[] = [];
      for (const r of results) {
        for (const row of r.rows ?? []) {
          const values = Object.values(row);
          if (values.length === 1 && typeof values[0] === 'string') lines.push(values[0] as string);
        }
      }
      const oks = lines.filter((l) => /^ok \d+/.test(l)).length;
      const notOks = lines.filter((l) => /^not ok \d+/.test(l));
      passed += oks;
      failed += notOks.length;
      const mark = notOks.length ? '✗' : '✓';
      console.log(`${mark} ${file}  ${oks} passed${notOks.length ? `, ${notOks.length} FAILED` : ''}`);
      if (notOks.length) {
        // show the failing lines and the diagnostics that follow them
        for (let i = 0; i < lines.length; i++) {
          if (/^not ok/.test(lines[i])) {
            const block = [lines[i]];
            for (let j = i + 1; j < lines.length && lines[j].startsWith('#'); j++) block.push(lines[j]);
            failures.push(`${file}: ${block.join('\n    ')}`);
          }
        }
      }
    } catch (e: any) {
      failed += 1;
      console.log(`✗ ${file}  ERROR: ${e.message}${e.where ? `\n    at ${e.where}` : ''}`);
      failures.push(`${file}: ${e.message}`);
    } finally {
      await client.query('rollback').catch(() => {});
    }
  }
  await client.end();
  console.log(`\n${passed} checks passed, ${failed} failed, ${files.length} files`);
  if (failures.length) {
    console.log('\nFailures:\n' + failures.map((f) => '  ' + f).join('\n'));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
