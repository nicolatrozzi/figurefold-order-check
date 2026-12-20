import assert from 'node:assert/strict';
import Check from '../engine.cjs';
import { actions } from './proofs.mjs';

function slipMatches(slip, line, all) {
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const [order, id, item, currency] = line.normalized;
  return typeof slip.id === 'string' && slip.id.trim() !== '' &&
    all.filter(s => s?.id === slip.id).length === 1 &&
    slip.order === order && slip.line === id && slip.item === item &&
    slip.currency === currency && slip.lineCount === 1 &&
    positive(slip.quantity) && positive(slip.unitCents) && positive(slip.totalCents) &&
    slip.totalCents <= 999999999999 && slip.quantity * slip.unitCents === slip.totalCents;
}

function classify(group, amountColumn) {
  const [first] = group;
  if (group.length === 1) {
    return first.problems.length === 1 && first.problems[0] === 'Check the decimal separator'
      ? 'separator' : null;
  }
  if (group.some(r => r.problems.length !== 1)) return null;
  if (first.problems[0] === 'Repeated line') return 'repeat';
  if (first.problems[0] !== 'Conflicting lines') return null;
  // Differing warehouse, shipment, notes or item fields may identify distinct events.
  const sameDetails = group.every(row => row.ready.every((v, i) =>
    i === amountColumn || v === first.ready[i]));
  return sameDetails ? 'conflict' : null;
}

function choose(group, topic, slip) {
  const [first] = group;
  if (topic === 'repeat') return first.cents === slip.totalCents ? first : null;
  if (topic === 'conflict') {
    const candidates = group.filter(r => r.cents === slip.totalCents);
    return candidates.length === 1 ? candidates[0] : null;
  }
  const text = first.normalized[4];
  if (!/^[1-9]\d{0,2}[.,]\d{3}$/.test(text)) return null;
  const value = Number(text.replace(/[.,]/, '')) * 100;
  return value === slip.totalCents ? first : null;
}

// Use verified rule objects returned by prove(). This function is pure with respect
// to the caller's data. No order or slip is sent to the MCP client.
export function review(csv, slips, proofs) {
  const { head, rows, map } = Check.parse(csv);
  const state = Check.make(head, rows, map);
  const initial = Check.inspect(state);
  const decisions = [];
  const amountColumn = map[4];
  for (const group of initial.groups.values()) {
    if (!group[0].problems.length) continue;
    const records = group.map(r => r.n);
    const topic = classify(group, amountColumn);
    const proof = proofs?.[topic];
    const hold = (reason) => decisions.push({ records, topic, outcome: 'hold', reason });
    if (!topic) { hold('Needs manual review'); continue; }
    if (!proof?.receiptId || !proof?.bundleSha256 || proof.code !== actions[topic]) {
      hold('Missing rule or wrong decision code'); continue;
    }
    const [order, line] = group[0].normalized;
    const found = slips.filter(s => s?.order === order && s.line === line);
    if (found.length !== 1 || !slipMatches(found[0], group[0], slips)) {
      hold('Need one consistent sales slip'); continue;
    }
    const [slip] = found;
    const kept = choose(group, topic, slip);
    if (!kept) { hold('Slip does not select one interpretation'); continue; }
    const remove = records.filter(n => n !== kept.n);
    for (const n of remove) state.data[n - 2].parked = true;
    const confirmed = Check.decimal(slip.totalCents);
    if (topic === 'separator') state.data[kept.n - 2].current[amountColumn] = confirmed;
    decisions.push({
      records, topic, outcome: 'proposed', keep: kept.n, setAside: remove,
      confirmed, currency: slip.currency, salesSlip: slip.id, rule: proof.code,
      queryReceipt: proof.receiptId, citation: proof.bundleSha256
    });
  }
  const result = Check.inspect(state);
  const { ready, review: held, parked } = result.counts;
  assert.equal(ready + held + parked, rows.length);
  const keys = result.records.filter(r => r.status === 'ready').map(r => r.key);
  assert.equal(new Set(keys).size, ready);
  return {
    before: initial.counts, after: result.counts,
    totals: Object.fromEntries([...result.totals].map(([c, n]) => [c, Check.decimal(n)])),
    decisions, clean: Check.cleaned(state, result), journal: proposalLog(state, result, decisions)
  };
}

function proposalLog(state, result, decisions) {
  const byRecord = new Map();
  for (const d of decisions) for (const n of d.records) byRecord.set(n, d);
  const head = ['Input record', 'Proposed status', 'Reason', 'Sales slip', 'Query receipt',
    ...state.head.map(h => 'Input / ' + h), ...state.head.map(h => 'Proposed / ' + h)];
  const rows = result.records.map(r => {
    const decision = byRecord.get(r.n);
    const reason = decision?.reason ?? decision?.rule ?? (r.problems.join('. ') ||
      (r.changed ? 'Fields standardised' : 'Unchanged'));
    return [r.n, r.status, reason, decision?.salesSlip ?? '', decision?.queryReceipt ?? '',
      ...r.raw, ...r.ready];
  });
  return Check.csv([head, ...rows]);
}
