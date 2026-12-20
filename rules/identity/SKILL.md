Preserve order identity

Match on the pair of order ID and line ID after trimming outer spaces. Keep the original string and case of each ID. Never coerce an identifier to a number. The orders 00042 and 42 are distinct. Lines 01 and 02 of the same order are distinct. Hold missing keys and control characters. Preserve source record numbers and every original field.

Review each export separately. This rule assumes one currency per line, a single store and no split shipments under the same line ID. If these assumptions fail, ask the owner which columns identify a line before grouping it.
