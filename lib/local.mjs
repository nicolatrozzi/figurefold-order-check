import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const here = (...parts) => resolve(root, ...parts);
export const read = (file) => readFileSync(file, 'utf8');
export const json = (file) => JSON.parse(read(file));
export const put = (file, obj) => writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
export const image = here('pack', 'orders.v5');
export const policy = here('pack', 'policy.json');
export const pin = () => json(here('pack', 'pin.json'));

export const topics = {
  identity: 'preserve order identity',
  repeat: 'repeated line',
  conflict: 'conflicting totals',
  separator: 'ambiguous separator',
  currency: 'currency subtotal',
  evidence: 'separate evidence',
  export: 'reconcile export'
};

export function cliPath(name) {
  return here('node_modules', '@knolo', name, 'bin', name === 'cli' ? 'knolo.mjs' : 'knolo-' + name + '.mjs');
}

export function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'order-check-'));
  mkdirSync(join(dir, 'audit'));
  const env = {
    PATH: process.env.PATH ?? '', HOME: dir, USERPROFILE: dir,
    TMPDIR: dir, TMP: dir, TEMP: dir, XDG_CONFIG_HOME: dir, XDG_CACHE_HOME: dir
  };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  function run(name, ...args) {
    return execFileSync(process.execPath, [cliPath(name), ...args], {
      cwd: dir, env, timeout: 30000, encoding: 'utf8', stdio: 'pipe'
    });
  }
  return { dir, env, run, cli: (...args) => run('cli', ...args), clean: () => rmSync(dir, { recursive: true, force: true }) };
}

export function config(target, auditDir) {
  const { sha256, stateRoot } = pin();
  put(target, {
    agentId: 'reviewer', auditDir,
    mounts: [{
      id: 'skills', path: image, sha256, stateRoot, policyPath: policy,
      agents: ['reviewer'], principal: 'box:reader'
    }]
  });
}
