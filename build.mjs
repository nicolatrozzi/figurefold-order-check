import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { here, json, put, scratch, topics } from './lib/local.mjs';

// Only the named rule files are copied, into an isolated home.
const tmp = scratch();
try {
  const skills = join(tmp.dir, 'skills');
  const managed = join(tmp.dir, 'managed-skills');
  mkdirSync(managed);
  for (const topic of Object.keys(topics)) {
    const target = join(skills, topic);
    mkdirSync(target, { recursive: true });
    copyFileSync(here('rules', topic, 'SKILL.md'), join(target, 'SKILL.md'));
  }
  const cfg = join(tmp.dir, 'box.config.json');
  tmp.run('box', 'init', '--config', cfg, '--skills', skills, '--managed-skills', managed, '--agent', 'reviewer');
  const { scopes, output } = json(cfg);
  for (const key of ['files', 'memory', 'transcripts']) assert.deepEqual(scopes[key].roots, []);
  assert.deepEqual(scopes.skills.roots, [skills, managed]);
  tmp.run('box', 'build', '--config', cfg);
  const pins = json(join(output, 'pins.json'));
  assert.deepEqual(Object.keys(pins.scopes), ['skills']);
  const { sha256, stateRoot } = pins.scopes.skills;
  const src = join(output, 'skills.v5');
  assert.equal(readFileSync(src).includes(tmp.dir), false);
  const checked = JSON.parse(tmp.cli('verify', src));
  assert.equal(checked.verified, true);
  assert.equal(checked.stateRoot, stateRoot);
  const dest = here(process.argv.includes('--release') ? 'pack' : 'local-build');
  mkdirSync(dest, { recursive: true });
  copyFileSync(src, join(dest, 'orders.v5'));
  copyFileSync(join(output, 'policy.json'), join(dest, 'policy.json'));
  put(join(dest, 'pin.json'), { sha256, stateRoot });
  console.log({ sha256, stateRoot });
} finally {
  tmp.clean();
}
