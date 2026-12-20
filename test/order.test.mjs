import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import Check from '../engine.cjs';
import { here, image, json, pin, read, scratch } from '../lib/local.mjs';
import { actions, prove, readProof } from '../lib/proofs.mjs';
import { review } from '../lib/review.mjs';

const csv = read(here('sample', 'orders.csv'));
const slips = json(here('sample', 'slips.json'));
const held = { ready: 9, review: 5, parked: 0 };
const done = { ready: 12, review: 0, parked: 2 };
const count = 14;
const mocked = Object.fromEntries(Object.entries(actions).map(([name, code]) =>
  [name, { code, receiptId: 'unit-test-' + name, bundleSha256: 'fixture' }]));
const run = (s = slips, p = mocked, input = csv) => review(input, s, p);
const rowsOf = text => Check.parse(text).rows;

test('interactive checker and command line share the same calculation code and example', () => {
  const html = read(here('index.html'));
  assert.ok(html.includes(read(here('engine.cjs')).trim()));
  assert.deepEqual(rowsOf(csv), Check.demo);
});

test('confirmed rows reconcile, with separate signed subtotals in integer cents', () => {
  const result = run();
  assert.deepEqual(result.before, held);
  assert.deepEqual(result.after, done);
  assert.deepEqual(result.totals, { CHF: '2497.65', EUR: '51.40' });
  assert.deepEqual(result.decisions.map(d => [d.keep, d.setAside]), [[4,[5]], [6,[7]], [8,[]]]);
  const rows = rowsOf(result.clean);
  assert.equal(rows.length, 12);
  assert.deepEqual(rows.filter(r => r[0] === '00042').map(r => r[1]), ['01', '02']);
  assert.equal(rows.filter(r => r[0] === '42').length, 1);
  for (const [id, amount] of [['00045','1200.00'], ['00046','0.00'], ['00047','-6.50']]) {
    assert.equal(rows.find(r => r[0] === id)[4], amount);
  }
  const log = rowsOf(result.journal);
  assert.equal(log.length, count);
  assert.equal(log[6][9], '1,200');
  assert.equal(log[6][14], '1200.00');
  assert.deepEqual(log[6].slice(3,5), ['S3','unit-test-separator']);
});

test('rules alone, slips alone or misrouted rule codes do not release the held records', () => {
  assert.deepEqual(run([]).after, held);
  assert.deepEqual(run(slips, {}).after, held);
  const { repeat, conflict, separator } = mocked;
  assert.deepEqual(run(slips, { repeat: separator, conflict: repeat, separator: conflict }).after, held);
});

for (const [label, patch] of Object.entries({
  'wrong currency': { currency: 'USD' }, 'wrong item': { item: 'Book' },
  'numeric order ID': { order: 43 }, 'unknown line': { line: '02' },
  'inconsistent quantity': { quantity: 3 }, 'unsupported line count': { lineCount: 2 },
  'zero price': { unitCents: 0 }, 'missing slip ID': { id: '' },
  'wrong total': { totalCents: 1 }, 'unsafe integer': { totalCents: 1e25 },
  'wrong but self-consistent price': { quantity: 1, unitCents: 701, totalCents: 701 }
})) {
  test('all cases remain held with ' + label, () => {
    assert.deepEqual(run(slips.map(s => ({ ...s, ...patch }))).after, held);
  });
}

test('even consistent copies of the same slip are ambiguous', () => {
  assert.deepEqual(run([...slips, ...slips]).after, held);
  assert.deepEqual(run(slips.map(s => ({ ...s, id: 'reused' }))).after, held);
});

test('contradiction affects only the matching key and never selects the first slip', () => {
  const alternative = { ...slips[1], id: 'S4', totalCents: 2300, unitCents: 2300 };
  for (const s of [[...slips, alternative], [alternative, ...slips]]) {
    const result = run(s);
    assert.deepEqual(result.after, { ready: 11, review: 2, parked: 1 });
    assert.equal(result.totals.EUR, '19.40');
  }
  const alt = run([slips[0], alternative, slips[2]]);
  assert.equal(alt.decisions[1].keep, 7);
  assert.equal(alt.totals.EUR, '42.40');
});

test('conflicts with two possible winners or another differing field remain held', () => {
  const third = csv + '"00044","01","Sketchbook","EUR","32.00"\r\n';
  assert.equal(run(slips, mocked, third).after.review, 3);
  const changed = csv.replace('"Sketchbook","EUR","23,00"', '"Book","EUR","23,00"');
  assert.equal(run(slips, mocked, changed).after.review, 2);
  const altered = Check.csv([[...Check.fields, 'Batch'],
    ...Check.demo.map((r, i) => [...r, i === 5 ? 'B' : 'A'])], 4);
  assert.equal(run(slips, mocked, altered).after.review, 2);
});

test('only a supported thousands interpretation is restored', () => {
  for (const value of ['0,120','12,000','1,201','-1,200','1.2.00','1200,000']) {
    const result = run(slips, mocked, csv.replace('1,200', value));
    assert.equal(result.after.review, 1, value);
  }
  assert.equal(run(slips, mocked, csv.replace('1,200','1.200')).after.review, 0);
});

test('ambiguous keys and invalid inputs are never guessed', () => {
  const changed = run(slips, mocked, csv.replace('00050', ''));
  assert.equal(changed.after.review, 1);
  assert.throws(() => run(slips, mocked, csv.replace('"Item"', '"Order"')));
  assert.throws(() => run(slips, mocked, csv.replace('"Item"', '"Other"')));
  assert.throws(() => run(slips, mocked, csv + '"incomplete'));
  assert.equal(Check.amount('0,01').cents, 1);
  assert.equal(Check.amount("1'240.00").cents, 124000);
  assert.equal(Check.amount('1.240,00').cents, 124000);
  assert.equal(Check.amount('1,240.00').cents, 124000);
});

test('free text with spreadsheet formula prefixes is protected on export', () => {
  for (const value of ['=2+1', '@name', '+2', '-4', '＝2', '  =sum(3)']) {
    const input = csv.replace('A5 notebook', value);
    const out = run(slips, mocked, input);
    assert.ok(rowsOf(out.clean)[0][2].startsWith("'"));
    assert.ok(rowsOf(out.journal)[0][7].startsWith("'"));
  }
});

test('the source rules rebuild to the same bytes and verified V5 root', () => {
  execFileSync(process.execPath, [here('build.mjs')], { timeout: 30000 });
  assert.deepEqual(readFileSync(here('local-build', 'orders.v5')), readFileSync(image));
  assert.deepEqual(json(here('local-build', 'pin.json')), pin());
  assert.deepEqual(json(here('local-build', 'policy.json')), json(here('pack', 'policy.json')));
});

test('all portable CLI outputs match replay and fresh MCP lookups', async () => {
  const tmp = scratch();
  try {
    const live = await prove(join(tmp.dir, 'proof'));
    for (const topic of Object.keys(actions)) {
      const saved = readProof(tmp, here('proof'), topic);
      assert.equal(saved.objectId, live[topic].objectId);
      assert.equal(saved.stateRoot, live[topic].stateRoot);
      assert.notEqual(saved.receiptId, live[topic].receiptId);
    }
    assert.deepEqual(run(slips, live).after, done);
    assert.deepEqual(run([], live).after, held);
    assert.deepEqual(run(slips.map(s => ({ ...s, quantity: 0 })), live).after, held);
  } finally { tmp.clean(); }
});
