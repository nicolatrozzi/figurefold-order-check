import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { here, json, put, read } from './lib/local.mjs';
import { prove } from './lib/proofs.mjs';
import { review } from './lib/review.mjs';

// Synthetic fixtures only. Fresh audit data and new exports stay out of the release.
const dir = mkdtempSync(here('local-demo-'));
const proofs = await prove(join(dir, 'proof'));
const csv = read(here('sample', 'orders.csv'));
const slips = json(here('sample', 'slips.json'));
const { clean, journal, ...summary } = review(csv, slips, proofs);
writeFileSync(join(dir, 'ready.csv'), clean);
writeFileSync(join(dir, 'review.csv'), journal);
put(join(dir, 'decisions.json'), summary);
const control = review(csv, [], proofs);
console.table({ 'Without sales slips': control.after, 'With sales slips': summary.after });
console.table(summary.decisions.map(({ topic, salesSlip, keep, setAside, confirmed, currency, queryReceipt }) =>
  ({ topic, salesSlip, keep, setAside: setAside.join(', ') || 'none', confirmed, currency, queryReceipt })));
console.log('Ready subtotals', summary.totals);
console.log('Review the proposals, CSV files and fresh proofs in', dir);
