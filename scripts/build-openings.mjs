// Builds src/data/openings.json from the Lichess chess-openings TSV files (CC0).
// Every move is validated with chess.js; invalid rows are reported and skipped.
import { Chess } from 'chess.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { positionKey } from '../src/lib/chess/position.ts';

const files = ['a', 'b', 'c', 'd', 'e'];
const commit = readFileSync('data/lichess/SOURCE_COMMIT', 'utf8').trim();
const rows = [];
const skipped = [];
for (const f of files) {
  const lines = readFileSync(`data/lichess/${f}.tsv`, 'utf8').split('\n');
  const header = lines[0].split('\t');
  if (header.join(',') !== 'eco,name,pgn') throw new Error(`Unexpected header in ${f}.tsv: ${header}`);
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const [eco, name, pgn] = line.split('\t');
    const chess = new Chess();
    const sans = [];
    const ucis = [];
    let ok = true;
    for (const tok of pgn.split(/\s+/)) {
      if (!tok || /^\d+\.+$/.test(tok)) continue;
      try {
        const m = chess.move(tok);
        sans.push(m.san);
        ucis.push(m.from + m.to + (m.promotion ?? ''));
      } catch {
        ok = false;
        break;
      }
    }
    if (!ok || !eco || !name || !sans.length) {
      skipped.push(`${f}.tsv: ${eco} ${name} ${pgn}`);
      continue;
    }
    rows.push({ eco, name, san: sans.join(' '), uci: ucis.join(' '), key: positionKey(chess.fen()) });
  }
}

// parent = the longest other entry whose move list is a strict prefix of this one
const byUci = new Map(rows.map((r, i) => [r.uci, i]));
const parents = rows.map((r) => {
  const mv = r.uci.split(' ');
  for (let n = mv.length - 1; n > 0; n--) {
    const p = byUci.get(mv.slice(0, n).join(' '));
    if (p !== undefined) return p;
  }
  return -1;
});

const names = new Map();
for (const r of rows) names.set(r.name, (names.get(r.name) ?? 0) + 1);
const dupNames = [...names].filter(([, n]) => n > 1).length;

const out = {
  source: 'https://github.com/lichess-org/chess-openings',
  commit,
  license: 'CC0-1.0',
  count: rows.length,
  // [eco, name, san moves, uci moves, position key, parent index]
  entries: rows.map((r, i) => [r.eco, r.name, r.san, r.uci, r.key, parents[i]]),
};
writeFileSync('src/data/openings.json', JSON.stringify(out));
const families = new Set(rows.map((r) => r.name.split(':')[0]));
console.log(`entries: ${rows.length}, skipped: ${skipped.length}, families: ${families.size}, ECO codes: ${new Set(rows.map((r) => r.eco)).size}, names used more than once: ${dupNames}`);
if (skipped.length) console.log('skipped rows:\n' + skipped.join('\n'));
