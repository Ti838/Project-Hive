// Verifies the migration against a real PostgreSQL: legacy data survives, re-running is a no-op,
// and anon/authenticated clients cannot reach the new tables or functions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MIGRATIONS, startLocalStack } from './stack/localStack.js';

test('platform migration is idempotent, preserves legacy rows and stays locked down', async (t) => {
  const stack = await startLocalStack({ migrations: [] });
  t.after(() => stack.stop());
  const { sql } = stack;

  const mkUser = async (e) => (await sql(
    "INSERT INTO users (email, password_hash, first_name, last_name) VALUES ($1, 'x', 'A', 'B') RETURNING id", [e])).rows[0].id;
  const owner = await mkUser('owner@example.test');
  const mate = await mkUser('mate@example.test');
  const team = (await sql("INSERT INTO teams (name, leader_id, max_members) VALUES ('T', $1, 8) RETURNING id", [owner])).rows[0].id;
  await sql("INSERT INTO team_members (team_id, user_id, role) VALUES ($1, $2, 'leader'), ($1, $3, 'member')", [team, owner, mate]);
  await sql("INSERT INTO projects (title, description, owner_id, team_id, repo_url, status) VALUES ('P', 'd', $1, $2, 'https://example.test/r', 'planning')", [owner, team]);

  const migration = await readFile(new URL(`../database/migrations/${MIGRATIONS[0]}`, import.meta.url), 'utf8');
  await sql(migration);
  await sql(migration);

  const project = (await sql('SELECT * FROM projects')).rows[0];
  assert.equal(project.title, 'P');
  assert.equal(project.status, 'planning');
  assert.equal(project.github_url, 'https://example.test/r');
  assert.equal((await sql('SELECT max_size FROM teams')).rows[0].max_size, 8);
  const members = (await sql('SELECT user_id, role FROM project_members ORDER BY role')).rows;
  assert.deepEqual(members, [{ user_id: owner, role: 'leader' }, { user_id: mate, role: 'member' }]);

  const noRls = (await sql("SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND relkind = 'r' AND NOT relrowsecurity")).rows;
  assert.deepEqual(noRls, []);
  for (const role of ['anon', 'authenticated']) {
    const fns = (await sql("SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND proname LIKE 'ph\\_%' AND has_function_privilege($1, p.oid, 'EXECUTE')", [role])).rows;
    assert.deepEqual(fns, [], `${role} must not execute privileged functions`);
    for (const table of ['ai_messages', 'project_members', 'university_verifications', 'notification_deliveries']) {
      const { rows } = await sql('SELECT has_table_privilege($1, $2, $3) AS ok', [role, `public.${table}`, 'SELECT']);
      assert.equal(rows[0].ok, false, `${role} must not read ${table}`);
    }
  }
  await assert.rejects(
    sql("INSERT INTO universities (name, normalized_name, country_code, country, verification_status) VALUES ('X', 'x', 'BD', 'Bangladesh', 'verified')"),
    /universities_verified_needs_evidence/,
  );
});
