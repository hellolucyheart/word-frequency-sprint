// Fastest Top-10 Word Frequency Sprint in Node.
//
// Strategy: one pass over the raw bytes, no string allocated per word.
//  - Words of 1-3 letters are counted in a direct-addressed table
//    (26 + 26^2 + 26^3 slots), indexed by their base-26 code.
//  - Longer words go into a custom open-addressing hash table over the
//    input buffer itself: each slot stores the word's offset, length,
//    count and 32-bit hash (h = h*31 + c). A probe only compares bytes
//    when hash and length already match, and equality is always decided
//    by comparing the full word, so hash collisions (including the
//    engineered pairs for common hashes) can never merge two words.
//  - The table is sized to the input (next power of two >= bytes/6)
//    and doubles if its load ever passes 3/4, so probing stays short
//    even when almost every word is distinct.
//  - The top 10 are selected from the distinct-word list only, keeping
//    a cached 10th-place threshold: a word below it is rejected with
//    one integer compare, ties are broken by byte-wise lexicographic
//    comparison in the buffer (a word that begins another comes first).
//    Strings are materialised only for the (at most) ten answer lines.
//
// Input bytes are lowercase a-z words separated by whitespace (spaces,
// tabs, LFs, CRs); any byte outside a-z is a separator. Counts fit in
// Int32 (the largest is about 131k). Standard library only.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const inPrefix = inDir.endsWith('/') ? inDir : inDir + '/';
const outPrefix = outDir.endsWith('/') ? outDir : outDir + '/';
let inName = '';
for (const name of readdirSync(inDir)) {
  if (name.endsWith('.in')) { inName = name; break; }
}
const buf = readFileSync(inPrefix + inName);
const n = buf.length;

// Hash table for words of 4+ letters, in one backing array.
let cap = 1024; // small inputs should not pay for a large table
while (cap < n / 6) cap *= 2;
let mem = new Int32Array(cap * 4);
let starts = mem.subarray(0, cap);
let lens = mem.subarray(cap, cap * 2);
let counts = mem.subarray(cap * 2, cap * 3); // 0 marks an empty slot
let hashes = mem.subarray(cap * 3, cap * 4);
let mask = cap - 1;
let tableDistinct = 0;

// Distinct words in first-seen order: a table slot index, or -1-key
// for a short word held in the direct table below.
let slots = new Int32Array(cap + 18278);
let nslots = 0;

// Direct table for 1-3 letter words: counts and first offset per code.
const shortMem = new Int32Array(36556);
const shortCounts = shortMem.subarray(0, 18278);
const shortStart = shortMem.subarray(18278);

function grow() {
  const oldStarts = starts, oldLens = lens, oldCounts = counts, oldHashes = hashes;
  cap *= 2;
  mem = new Int32Array(cap * 4);
  starts = mem.subarray(0, cap);
  lens = mem.subarray(cap, cap * 2);
  counts = mem.subarray(cap * 2, cap * 3);
  hashes = mem.subarray(cap * 3, cap * 4);
  mask = cap - 1;
  const newSlots = new Int32Array(cap + 18278);
  let m = 0;
  for (let si = 0; si < nslots; si++) {
    const sl = slots[si];
    if (sl < 0) { newSlots[m++] = sl; continue; }
    const h = oldHashes[sl];
    let idx = (h ^ (h >>> 13)) & mask;
    while (counts[idx] !== 0) idx = (idx + 1) & mask;
    starts[idx] = oldStarts[sl];
    lens[idx] = oldLens[sl];
    counts[idx] = oldCounts[sl];
    hashes[idx] = h;
    newSlots[m++] = idx;
  }
  slots = newSlots;
  nslots = m;
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 0;
  let code = 0; // base-26 code of the first 3 letters
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = ((h << 5) - h + c) | 0;
    if (i - start < 3) code = code * 26 + (c - 97);
    i++;
  }
  const len = i - start;
  if (len <= 3) {
    const key = len === 1 ? code : len === 2 ? 26 + code : 702 + code;
    if (shortCounts[key] === 0) {
      shortStart[key] = start;
      slots[nslots++] = -1 - key;
    }
    shortCounts[key]++;
    continue;
  }
  let idx = (h ^ (h >>> 13)) & mask;
  while (true) {
    if (counts[idx] === 0) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      slots[nslots++] = idx;
      tableDistinct++;
      if (tableDistinct * 4 > cap * 3) grow();
      break;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      const s = starts[idx];
      let eq = true;
      for (let k = 0; k < len; k++) {
        if (buf[s + k] !== buf[start + k]) { eq = false; break; }
      }
      if (eq) { counts[idx]++; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Byte-wise lexicographic compare of buf[a..a+la] with buf[b..b+lb].
function lexCmp(a, la, b, lb) {
  const m = la < lb ? la : lb;
  for (let k = 0; k < m; k++) {
    const d = buf[a + k] - buf[b + k];
    if (d !== 0) return d;
  }
  return la - lb;
}

// Top 10, best first: count descending, then word ascending.
const tS = new Int32Array(10);
const tL = new Int32Array(10);
const tC = new Int32Array(10);
let tn = 0;
let thrC = -1, thrS = 0, thrL = 0; // cached 10th place, once full
for (let si = 0; si < nslots; si++) {
  const sl = slots[si];
  let st, ln, ct;
  if (sl >= 0) {
    st = starts[sl]; ln = lens[sl]; ct = counts[sl];
  } else {
    const key = -1 - sl;
    st = shortStart[key];
    ln = key < 26 ? 1 : key < 702 ? 2 : 3;
    ct = shortCounts[key];
  }
  if (tn === 10) {
    if (ct < thrC) continue;
    if (ct === thrC && lexCmp(st, ln, thrS, thrL) > 0) continue;
  }
  let j = tn < 10 ? tn : 9;
  while (j > 0) {
    const pc = tC[j - 1];
    if (pc > ct || (pc === ct && lexCmp(tS[j - 1], tL[j - 1], st, ln) < 0)) break;
    j--;
  }
  const topEnd = tn < 10 ? tn : 9;
  for (let k = topEnd; k > j; k--) {
    tS[k] = tS[k - 1]; tL[k] = tL[k - 1]; tC[k] = tC[k - 1];
  }
  tS[j] = st; tL[j] = ln; tC[j] = ct;
  if (tn < 10) tn++;
  if (tn === 10) { thrC = tC[9]; thrS = tS[9]; thrL = tL[9]; }
}

let out = '';
for (let j = 0; j < tn; j++) {
  out += buf.toString('latin1', tS[j], tS[j] + tL[j]) + ' ' + tC[j] + '\n';
}
writeFileSync(outPrefix + inName.slice(0, -3) + '.out', out);
