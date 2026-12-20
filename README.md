# Figurefold order check

A sales export lists `1,200` as the price. A Knolo receipt can show which rule was retrieved. Only a sales record can establish the amount. Here the fictional shop confirms 100 sets at CHF 12.00, so the proposed total is CHF 1200.00.

[One-page example](Overview.pdf) · [Seven rules](rules) · [Portable receipts](proof) · [Apache 2.0](LICENSE)

## Try it

Open `index.html` locally. Select **View receipts** and apply the three sample receipts. This standalone browser exercise uses the same parser as the command line. It works without an account or server. The command line adds verified Knolo lookups.

Use Node.js 24 and npm. Installation fetches the locked packages. The checks and demo then run locally.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo
```

| Evidence supplied | Ready | Held | Set aside |
| --- | ---: | ---: | ---: |
| Verified rules only | 9 | 5 | 0 |
| Same rules and three sales slips | 12 | 0 | 2 |

The demo writes proposed rows, a full log, decisions and three exported receipts to a new `local-demo-*` folder. Order 00043 has one confirmed line. Of two prices for 00044 only EUR 32.00 matches. The slip for 00045 resolves the comma. Ready subtotals are CHF 2497.65 and EUR 51.40.

## Replay a saved receipt

```sh
npx --no-install knolo verify pack/orders.v5
npx --no-install knolo receipt verify proof/separator.receipt.json --pack pack/orders.v5
npx --no-install knolo receipt cite proof/separator.receipt.json --pack pack/orders.v5
```

[Pin](pack/pin.json) for the included V5 image

```text
sha256     8f458cb234909d680ebefab0f01555bdc57c74723802b37aef22547d3f8a264f
stateRoot  sha256-878c99a98135275e5114407c3ae3a14f52c4fd76bc008051a37985f2b01c1ee6
```

| Rule | Bundle | Output |
| --- | --- | --- |
| Repeated line | [receipt](proof/repeat.receipt.json) | [verify](proof/repeat.verify.json) · [cite](proof/repeat.cite.json) |
| Conflicting totals | [receipt](proof/conflict.receipt.json) | [verify](proof/conflict.verify.json) · [cite](proof/conflict.cite.json) |
| Ambiguous separator | [receipt](proof/separator.receipt.json) | [verify](proof/separator.verify.json) · [cite](proof/separator.cite.json) |

## How it works

- `npm run pack` runs Knolo Box with only the seven listed rule files in an isolated home. The output goes to `local-build`. The tests compare it byte for byte with the included image.
- `npm run prove` mounts the pinned image over stdio. Search uses generic topics only. Each hit must be unique, match all terms and return the exact source via `knolo_get`. The three decision rules are exported with `knolo receipt export --redact`, verified and cited. Fresh IDs and times differ. The tests compare the retrieved object IDs and state root with the saved proofs.
- The demo applies only the three recognised decision codes. A conflicting, duplicated or missing slip leaves the affected rows on hold. The CLI reads only the fictional fixtures. It sends no order data to Knolo.

Assume one shop, one record per order and line, and currencies with two decimal places. Split shipments or bundles may need different keys. Review every proposal before use. Keep the original export and import IDs as text. A leading apostrophe protects formula-like text in CSV output.

Based on the Knolo [pack and mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) guides.
