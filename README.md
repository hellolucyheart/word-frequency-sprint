# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/hellolucyheart/word-frequency-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/hellolucyheart/word-frequency-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Top-10 most frequent words (count descending, then word ascending) from
lowercase ASCII text, in Node.js with the standard library only. Least
CPU wins.

## How it works

`main.ts` reads the single `.in` file in `MAKEFUN_INPUT_DIR` (default
`/input`) and writes `<word> <count>` lines to the matching `.out` file
in `MAKEFUN_OUTPUT_DIR` (default `/output`), in one pass over the raw
bytes with no string allocated per word:

- Words of 1–3 letters are counted in a direct-addressed table
  (26 + 26² + 26³ slots) indexed by their base-26 code.
- Longer words go into a custom open-addressing hash table over the
  input buffer: each slot stores offset, length, count and a 32-bit
  `h = h*31 + c` hash. A probe compares bytes only when hash and
  length already match, and equality is always decided by the full
  word, so hash collisions can never merge two different words
  (`constructor` and 3,000-letter words included).
- The table is sized to the input and doubles past 3/4 load, so
  probing stays short even when almost every word is distinct.
- The top 10 are selected from the distinct-word list against a cached
  10th-place threshold (one integer compare rejects most words), ties
  broken by byte-wise lexicographic order in the buffer. Strings are
  materialised only for the answer lines.

Verified against the kit's public examples and a reference
implementation on fuzzed inputs (mixed whitespace, ties at 10th place,
long shared-prefix words, 20,000 distinct words forcing table growth).

Built for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636).
Join make.fun with referral code `68wvraae`: https://make.fun/?ref=68wvraae
