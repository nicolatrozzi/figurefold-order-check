Resolve conflicting totals

Hold every row of a shared key with differing values. Require exactly one matching sales slip for a single line, item and currency. Check that positive whole units times the integer unit price in cents equals the confirmed total. If the rows disagree only on the price and exactly one total matches, retain that record. Set the other records aside. Keep the group on hold if another column differs, if no total matches or if several rows could be the match.

For example, EUR 32.00 wins over EUR 23.00 only if the slip independently confirms EUR 32.00. Neither row order nor price magnitude is evidence.

Decision code KEEP_UNIQUE_MATCH
