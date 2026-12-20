Check an ambiguous separator

A lone comma or dot with three trailing digits can indicate a group of thousands or a decimal value with excess precision. Keep the field on hold. For a single positive line, require one matching slip with item, currency, one line and positive integer units times unit cents equal to the confirmed cents. Require the digits on the source line to agree with the thousands interpretation. Use the confirmed total with two decimal places. Leave other formats and unsupported precision on hold.

For example, 1,200 becomes 1200.00 if a slip shows 100 units at CHF 12.00 and CHF 1200.00 in total. A slip for CHF 12.00 does not support that correction.

Decision code RESTORE_CONFIRMED_TOTAL
