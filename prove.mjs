import { mkdtempSync } from 'node:fs';
import { here } from './lib/local.mjs';
import { prove } from './lib/proofs.mjs';

const dest = process.argv.includes('--release') ? here('proof') : mkdtempSync(here('local-proof-'));
const verified = await prove(dest);
for (const [topic, { receiptId, code }] of Object.entries(verified)) {
  console.log(topic, receiptId, code);
}
console.log('Saved receipts and CLI output in', dest);
