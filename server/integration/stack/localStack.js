// Disposable local Supabase-compatible stack: embedded PostgreSQL + the real PostgREST
// binary + an in-memory Storage/Auth shim. Used by integration tests and local demos.
// Never point this at a shared database; it always creates and deletes its own.

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.resolve(HERE, '../../database');
const JWT_SECRET = crypto.randomBytes(32).toString('hex');

export const MIGRATIONS = ['20261227_platform_completion.sql'];

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

export async function startLocalStack({ port = 0, migrations = MIGRATIONS } = {}) {
  const postgrestBin = process.env.POSTGREST_BIN;
  if (!postgrestBin) {
    throw new Error('Set POSTGREST_BIN to a PostgREST executable (https://github.com/PostgREST/postgrest/releases).');
  }
  const { default: EmbeddedPostgres } = await import('embedded-postgres');

  const dir = await mkdtemp(path.join(os.tmpdir(), 'ph-stack-'));
  const pgPort = await freePort();
  const pg = new EmbeddedPostgres({
    databaseDir: path.join(dir, 'db'),
    user: 'postgres',
    password: 'postgres',
    port: pgPort,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: () => {},
  });

  let rest;
  let proxy;
  let client;
  const stop = async () => {
    if (proxy) { proxy.closeAllConnections?.(); await new Promise((r) => proxy.close(r)); }
    if (rest && rest.exitCode === null) {
      await new Promise((r) => { rest.once('exit', r); rest.kill(); });
    }
    if (client) await client.end().catch(() => {});
    await pg.stop().catch(() => {});
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  };

  try {
    await pg.initialise();
    await pg.start();
    client = pg.getPgClient();
    await client.connect();
    const run = async (file) => {
      try {
        await client.query(await readFile(file, 'utf8'));
      } catch (e) {
        throw new Error(`${path.basename(file)}: ${e.message} ${e.position ? `(at char ${e.position})` : ''} ${e.where || ''}`);
      }
    };
    await run(path.join(HERE, 'bootstrap.sql'));
    await run(path.join(DB_DIR, 'schema.sql'));
    for (const m of migrations) await run(path.join(DB_DIR, 'migrations', m));

    const restPort = await freePort();
    // PostgREST on Windows needs libpq.dll, which ships inside the embedded Postgres package.
    const libpqDirs = process.platform === 'win32'
      ? ['bin', 'lib'].map((d) => path.resolve(HERE, '../../node_modules/@embedded-postgres/windows-x64/native', d))
      : [];
    const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH';
    rest = spawn(postgrestBin, [], {
      env: {
        ...process.env,
        [pathKey]: [...libpqDirs, process.env[pathKey]].join(path.delimiter),
        PGRST_DB_URI: `postgres://authenticator:authenticator@127.0.0.1:${pgPort}/postgres`,
        PGRST_DB_SCHEMAS: 'public',
        PGRST_DB_ANON_ROLE: 'anon',
        PGRST_JWT_SECRET: JWT_SECRET,
        PGRST_SERVER_HOST: '127.0.0.1',
        PGRST_SERVER_PORT: String(restPort),
        PGRST_LOG_LEVEL: 'crit',
      },
      stdio: 'ignore',
    });

    const objects = new Map(); // "bucket/path" -> { body, type }
    const authUsers = new Map(); // access token -> Supabase auth user, seeded by tests
    proxy = http.createServer(async (req, res) => {
      const json = (code, body) => {
        res.writeHead(code, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      const url = new URL(req.url, 'http://local');
      if (url.pathname.startsWith('/rest/v1')) {
        const upstream = http.request({
          host: '127.0.0.1', port: restPort, method: req.method,
          path: req.url.slice('/rest/v1'.length) || '/',
          headers: { ...req.headers, host: `127.0.0.1:${restPort}` },
        }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); });
        upstream.on('error', () => json(503, { message: 'postgrest unavailable' }));
        return req.pipe(upstream);
      }
      if (url.pathname === '/auth/v1/user') {
        const token = (req.headers.authorization || '').replace('Bearer ', '');
        const user = authUsers.get(token);
        return user ? json(200, user) : json(401, { msg: 'invalid token' });
      }
      const p = decodeURIComponent(url.pathname);
      if (p.startsWith('/storage/v1/object/sign/')) {
        const key = p.slice('/storage/v1/object/sign/'.length);
        if (req.method === 'POST') {
          await readBody(req);
          return objects.has(key) ? json(200, { signedURL: `/object/sign/${encodeURI(key)}?token=local` }) : json(400, { message: 'Object not found' });
        }
        const o = objects.get(key);
        if (!o) return json(404, { message: 'not found' });
        res.writeHead(200, { 'content-type': o.type });
        return res.end(o.body);
      }
      if (p.startsWith('/storage/v1/object/public/')) {
        const o = objects.get(p.slice('/storage/v1/object/public/'.length));
        if (!o) return json(404, { message: 'not found' });
        res.writeHead(200, { 'content-type': o.type });
        return res.end(o.body);
      }
      if (p.startsWith('/storage/v1/object/')) {
        const key = p.slice('/storage/v1/object/'.length);
        if (req.method === 'DELETE') {
          const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || '{}');
          prefixes.forEach((x) => objects.delete(`${key}/${x}`));
          return json(200, prefixes.map((name) => ({ name })));
        }
        objects.set(key, { body: await readBody(req), type: req.headers['content-type'] || 'application/octet-stream' });
        return json(200, { Key: key, Id: key });
      }
      if (p === '/storage/v1/bucket') return json(200, []);
      return json(404, { message: 'not found' });
    });
    await new Promise((resolve, reject) => {
      proxy.once('error', reject);
      proxy.listen(port, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${proxy.address().port}`;
    const sign = (role) => jwt.sign({ role }, JWT_SECRET, { expiresIn: '1d' });
    const serviceKey = sign('service_role');

    const deadline = Date.now() + 20000;
    for (;;) {
      const r = await fetch(`${url}/rest/v1/users?select=id&limit=1`, { headers: { authorization: `Bearer ${serviceKey}` } }).catch(() => null);
      if (r?.ok) break;
      if (rest.exitCode !== null) throw new Error(`PostgREST exited early with code ${rest.exitCode}`);
      if (Date.now() > deadline) throw new Error(`PostgREST did not become ready (${r?.status}: ${await r?.text().catch(() => '')})`);
      await new Promise((r2) => setTimeout(r2, 150));
    }
    return { url, serviceKey, anonKey: sign('anon'), sql: (q, v) => client.query(q, v), objects, authUsers, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}
