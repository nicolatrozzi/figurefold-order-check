import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { cliPath, config, here, image, json, pin, read, scratch, topics } from './local.mjs';

export const actions = {
  repeat: 'KEEP_FIRST_CONFIRMED',
  conflict: 'KEEP_UNIQUE_MATCH',
  separator: 'RESTORE_CONFIRMED_TOTAL'
};

export function readProof(tmp, dir, topic, record = false) {
  const bundlePath = join(dir, topic + '.receipt.json');
  const bundle = json(bundlePath);
  const { receipt } = bundle;
  const { sha256, stateRoot } = pin();
  assert.equal(receipt.query, topics[topic]);
  assert.equal(receipt.hitCount, 1);
  assert.equal(receipt.match, 'all');
  assert.equal(bundle.redacted.caller, true);
  const results = {};
  for (const task of ['verify', 'cite']) {
    const file = join(dir, topic + '.' + task + '.json');
    const text = tmp.cli('receipt', task, bundlePath, '--pack', image);
    const output = JSON.parse(text);
    if (record) writeFileSync(file, text);
    else assert.deepEqual(output, json(file));
    results[task] = output;
  }
  const { verify, cite } = results;
  assert.equal(verify.ok, true);
  assert.equal(verify.receiptId, receipt.receiptId);
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.byteSha256, sha256);
  assert.equal(verify.stateRoot, stateRoot);
  assert.equal(cite.version, 'knolo-verified-answer-v1');
  assert.deepEqual(cite.pack, { byteSha256: sha256, stateRoot });
  return {
    receiptId: verify.receiptId, objectId: receipt.queryResult.hits[0].objectId,
    bundleSha256: cite.bundleSha256, stateRoot
  };
}

// The client sends only the seven fixed queries. It never receives order data.
export async function prove(dir) {
  const tmp = scratch();
  const client = new Client({ name: 'order-check', version: '1.0.0' });
  const call = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError && result.structuredContent, JSON.stringify(result.content));
    return result.structuredContent;
  };
  try {
    mkdirSync(dir, { recursive: true });
    const cfg = join(tmp.dir, 'mount.json');
    config(cfg, join(tmp.dir, 'audit'));
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [cliPath('mcp'), '--config', cfg],
      cwd: tmp.dir, env: tmp.env, stderr: 'inherit'
    }));
    const proofs = {};
    for (const [topic, query] of Object.entries(topics)) {
      const { hits } = await call('knolo_search', { query });
      assert.equal(hits.length, 1, topic + ' must identify one rule');
      const { imageId, objectId, stateRoot, receiptId, match } = hits[0];
      assert.equal(imageId, 'skills');
      assert.equal(stateRoot, pin().stateRoot);
      assert.equal(match, 'all');
      const rule = await call('knolo_get', { imageId, objectId, stateRoot });
      assert.equal(rule.objectId, objectId);
      assert.equal(rule.stateRoot, stateRoot);
      const body = rule.content.slice(rule.content.indexOf('\n\n') + 2);
      assert.equal(body, read(here('rules', topic, 'SKILL.md')).trim());
      assert.equal(rule.content.split('\n')[0], 'source: skills/' + topic + '/SKILL.md');
      if (!Object.hasOwn(actions, topic)) continue;
      const code = /^Decision code ([A-Z_]+)$/m.exec(body)?.[1];
      assert.equal(code, actions[topic]);
      const target = join(dir, topic + '.receipt.json');
      tmp.cli('receipt', 'export', receiptId, '--config', cfg, '--out', target, '--redact');
      const proof = readProof(tmp, dir, topic, true);
      assert.equal(proof.receiptId, receiptId);
      assert.equal(proof.objectId, objectId);
      proofs[topic] = { ...proof, code };
    }
    return proofs;
  } finally {
    try { await client.close(); } finally { tmp.clean(); }
  }
}
