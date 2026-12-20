// SCCE. Copyright (c) 2026 Ryan P. Walsh. All rights reserved.
// Proprietary: made available for inspection only. No license granted except by separate written agreement. See LICENSE.
import { describe, expect, it, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolvePgConnection } from '../lib/pgConfig.js';

function makeRootWithConfig(config: unknown): string {
  const root = mkdtempSync(join(tmpdir(), 'scce-mcp-pgcfg-'));
  writeFileSync(join(root, 'README.md'), '# marker');
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
  mkdirSync(join(root, 'packages', 'kernel', 'src'), { recursive: true });
  writeFileSync(join(root, 'packages', 'kernel', 'src', 'kernel.ts'), '// marker');
  writeFileSync(join(root, 'scce.config.json'), JSON.stringify(config));
  return root;
}

const PG_KEYS = ['SCCE_DATABASE_URL', 'SCCE_CONFIG', 'DATABASE_URL', 'PG_URL', 'PGDATABASE', 'PGUSER', 'PGHOST', 'PGPORT', 'PGSERVICE', 'PGPASSFILE', 'SCCE_REPO_ROOT', 'SCCE_PG_DATABASE'] as const;
const originalEnv: Record<string, string | undefined> = {};
for (const key of PG_KEYS) originalEnv[key] = process.env[key];
const created: string[] = [];

afterEach(() => {
  for (const key of PG_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function clearPgEnv() {
  for (const key of PG_KEYS) delete process.env[key];
}

describe('resolvePgConnection', () => {
  it('reports config_missing when nothing is configured', () => {
    const root = makeRootWithConfig({});
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(false);
  });

  it('prefers an explicit SCCE_DATABASE_URL', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://config-only/db', schema: 'from_config' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    process.env.SCCE_DATABASE_URL = 'postgresql://from-env/db';
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.info.connectionArgs).toEqual(['-d', 'postgresql://from-env/db']);
  });

  it('defaults the inspection schema from scce.config.json rather than "public"', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://cfg/db', schema: 'scce3_runtime' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.defaultSchema).toBe('scce3_runtime');
      expect(result.info.schemaSource).toBe('scce-config');
    }
  });

  it('falls back to "public" only when no config schema is available', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://cfg/db' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.defaultSchema).toBe('public');
      expect(result.info.schemaSource).toBe('default');
    }
  });

  it('treats usable PG* env vars as sufficient without a URL', () => {
    const root = makeRootWithConfig({});
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    process.env.PGDATABASE = 'scce';
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.info.connectionArgs).toEqual([]);
  });

  it('rewrites a config URL naming the maintenance database to the active brain', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://postgres:pw@127.0.0.1:5433/postgres' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.connectionArgs).toEqual(['-d', 'postgresql://postgres:pw@127.0.0.1:5433/scce_trace_one']);
      expect(result.info.databaseName).toBe('scce_trace_one');
      expect(result.info.databaseSource).toBe('fallback');
    }
  });

  it('rewrites a config URL with no database name to the active brain', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://host:5433/' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.databaseName).toBe('scce_trace_one');
      expect(result.info.databaseSource).toBe('fallback');
    }
  });

  it('never rewrites an explicit env URL, even one naming postgres', () => {
    const root = makeRootWithConfig({});
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    process.env.SCCE_DATABASE_URL = 'postgresql://env/postgres';
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.connectionArgs).toEqual(['-d', 'postgresql://env/postgres']);
      expect(result.info.databaseName).toBe('postgres');
      expect(result.info.databaseSource).toBe('env');
    }
  });

  it('SCCE_PG_DATABASE overrides any URL database, env or config', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://cfg/real_brain' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    process.env.SCCE_PG_DATABASE = 'chosen_brain';
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.connectionArgs).toEqual(['-d', 'postgresql://cfg/chosen_brain']);
      expect(result.info.databaseName).toBe('chosen_brain');
      expect(result.info.databaseSource).toBe('override');
    }
  });

  it('config database.name overrides the URL database but loses to SCCE_PG_DATABASE', () => {
    const root = makeRootWithConfig({ database: { url: 'postgresql://cfg/real_brain', name: 'named_brain' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const named = resolvePgConnection();
    expect(named.ok).toBe(true);
    if (named.ok) expect(named.info.databaseName).toBe('named_brain');
    process.env.SCCE_PG_DATABASE = 'env_brain';
    const overridden = resolvePgConnection();
    expect(overridden.ok).toBe(true);
    if (overridden.ok) expect(overridden.info.databaseName).toBe('env_brain');
  });

  it('PG* env without PGDATABASE defaults to the active brain instead of postgres', () => {
    const root = makeRootWithConfig({});
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    process.env.PGHOST = '127.0.0.1';
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.connectionArgs).toEqual(['-d', 'scce_trace_one']);
      expect(result.info.databaseName).toBe('scce_trace_one');
      expect(result.info.databaseSource).toBe('fallback');
    }
  });

  it('keyword/value config strings get dbname replaced, not a URL rewrite', () => {
    const root = makeRootWithConfig({ database: { url: 'host=127.0.0.1 port=5433 dbname=postgres' } });
    created.push(root);
    clearPgEnv();
    process.env.SCCE_REPO_ROOT = root;
    const result = resolvePgConnection();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.connectionArgs).toEqual(['-d', 'host=127.0.0.1 port=5433 dbname=scce_trace_one']);
      expect(result.info.databaseName).toBe('scce_trace_one');
    }
  });
});
