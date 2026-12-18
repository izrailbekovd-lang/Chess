import { addMove, createOpening, START_FEN, turnOf, type Opening, type Side } from './tree';

/** Structured so the UI can show errors in the current language. */
export type PgnError = { type: 'illegal'; san: string } | { type: 'fen' };

/** Elements of the PGN standard that are skipped on import (reported to the user). */
export type PgnWarning = { type: 'nag' | 'null' | 'command' | 'parens'; count: number };

export interface PgnGame {
  headers: Record<string, string>;
  opening: Opening;
  errors: PgnError[];
  warnings: PgnWarning[];
}

type Token =
  | { t: 'move'; v: string }
  | { t: 'comment'; v: string }
  | { t: 'open' }
  | { t: 'close' }
  | { t: 'result' };

interface Skipped {
  nag: number;
  null: number;
  command: number;
  parens: number;
}

function tokenize(body: string, skipped: Skipped): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === '{') {
      const end = body.indexOf('}', i);
      const stop = end === -1 ? body.length : end;
      let text = body.slice(i + 1, stop);
      // embedded commands like [%clk 0:03:00] or [%eval 0.3] are not supported
      text = text.replace(/\[%[^\]]*\]/g, () => {
        skipped.command++;
        return '';
      });
      tokens.push({ t: 'comment', v: text.replace(/\s+/g, ' ').trim() });
      i = stop + 1;
    } else if (ch === ';') {
      const end = body.indexOf('\n', i);
      const stop = end === -1 ? body.length : end;
      tokens.push({ t: 'comment', v: body.slice(i + 1, stop).trim() });
      i = stop + 1;
    } else if (ch === '(') {
      tokens.push({ t: 'open' });
      i++;
    } else if (ch === ')') {
      tokens.push({ t: 'close' });
      i++;
    } else if (ch === '$') {
      // NAG — skip
      skipped.nag++;
      i++;
      while (i < body.length && /\d/.test(body[i])) i++;
    } else {
      let j = i;
      while (j < body.length && !/[\s{}();]/.test(body[j])) j++;
      let word = body.slice(i, j);
      i = j;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(word)) {
        tokens.push({ t: 'result' });
        continue;
      }
      // strip move numbers like "12." "12..." possibly glued to move "12.e4"
      word = word.replace(/^\d+\.+/, '');
      if (!word || /^\.+$/.test(word)) continue;
      if (word === '--' || word === 'Z0' || word === '@@@@') {
        // null move: the rest of this line cannot be followed
        skipped.null++;
        tokens.push({ t: 'move', v: '--' });
        continue;
      }
      // strip annotations !? etc
      word = word.replace(/[!?]+$/, '');
      if (word) tokens.push({ t: 'move', v: word });
    }
  }
  return tokens;
}

function splitGames(text: string): { headers: Record<string, string>; body: string }[] {
  const games: { headers: Record<string, string>; body: string }[] = [];
  const lines = text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').split('\n');
  let headers: Record<string, string> = {};
  let body: string[] = [];
  let inBody = false;
  const flush = () => {
    const b = body.join('\n').trim();
    if (b || Object.keys(headers).length) games.push({ headers, body: b });
    headers = {};
    body = [];
    inBody = false;
  };
  for (const line of lines) {
    const m = line.match(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/);
    if (m) {
      if (inBody) flush();
      headers[m[1]] = m[2].replace(/\\"/g, '"');
    } else if (line.trim()) {
      inBody = true;
      body.push(line);
    }
  }
  flush();
  return games;
}

/** Parse a PGN text (one or several games, with variations and comments). */
export function parsePgn(text: string, defaultSide: Side = 'w', defaultName = 'Импортированный вариант'): PgnGame[] {
  return splitGames(text).map(({ headers, body }) => {
    const errors: PgnError[] = [];
    const fen = headers.FEN || START_FEN;
    const event = headers.Event && headers.Event !== '?' ? headers.Event : '';
    const name = headers.Opening || event || defaultName;
    const sideHeader = (headers.TrainingSide || headers.Side || '').toLowerCase();
    const side: Side = /^[bчq]/.test(sideHeader) ? 'b' : /^[wбo]/.test(sideHeader) ? 'w' : defaultSide;
    let opening: Opening;
    try {
      opening = createOpening(name, side, fen);
    } catch {
      opening = createOpening(name, side);
      errors.push({ type: 'fen' });
    }
    if (headers.Variation) opening.description = headers.Variation;

    const skipped: Skipped = { nag: 0, null: 0, command: 0, parens: 0 };
    const tokens = tokenize(body, skipped);
    // stack of {prev: node before last move, cur: current node}
    let cur = opening.rootId;
    let prev: string | null = null;
    const stack: { cur: string; prev: string | null }[] = [];
    let skipDepth = 0; // when a move fails inside a variation, skip rest of it
    for (const tok of tokens) {
      if (skipDepth > 0) {
        if (tok.t === 'open') skipDepth++;
        else if (tok.t === 'close') {
          skipDepth--;
          if (skipDepth === 0) {
            const s = stack.pop();
            if (s) {
              cur = s.cur;
              prev = s.prev;
            }
          }
        }
        continue;
      }
      if (tok.t === 'move') {
        const next = tok.v === '--' ? null : addMove(opening, cur, tok.v);
        if (!next) {
          if (tok.v !== '--') errors.push({ type: 'illegal', san: tok.v });
          if (stack.length) {
            skipDepth = 1;
          } else break;
          continue;
        }
        prev = cur;
        cur = next;
      } else if (tok.t === 'comment') {
        if (!tok.v) continue;
        const node = opening.nodes[cur];
        node.comment = node.comment ? `${node.comment} ${tok.v}` : tok.v;
      } else if (tok.t === 'open') {
        stack.push({ cur, prev });
        // variation replaces last move: go back to the position before it
        if (prev) {
          cur = prev;
          prev = opening.nodes[prev].parent;
        }
      } else if (tok.t === 'close') {
        const s = stack.pop();
        if (s) {
          cur = s.cur;
          prev = s.prev;
        } else skipped.parens++;
      }
    }
    if (stack.length && !skipDepth) skipped.parens += stack.length;
    const warnings: PgnWarning[] = (['nag', 'null', 'command', 'parens'] as const)
      .filter((k) => skipped[k] > 0)
      .map((k) => ({ type: k, count: skipped[k] }));
    return { headers, opening, errors, warnings };
  });
}

function escapeComment(c: string) {
  return c.replace(/[{}]/g, '');
}

/** Export an opening tree to PGN with variations. */
export function exportPgn(opening: Opening): string {
  const root = opening.nodes[opening.rootId];
  const headers: [string, string][] = [
    ['Event', opening.name],
    ['Site', 'DebutAtlas'],
    ['Opening', opening.name],
    ['TrainingSide', opening.side === 'w' ? 'White' : 'Black'],
  ];
  if (opening.description) headers.push(['Variation', opening.description]);
  if (root.fen !== START_FEN) {
    headers.push(['SetUp', '1'], ['FEN', root.fen]);
  }
  headers.push(['Result', '*']);
  const out: string[] = [];
  if (root.comment) out.push(`{${escapeComment(root.comment)}}`);

  const numFor = (fenBefore: string, force: boolean) => {
    const parts = fenBefore.split(' ');
    const n = parts[5] ?? '1';
    if (turnOf(fenBefore) === 'w') return `${n}. `;
    return force ? `${n}... ` : '';
  };

  // writes the line starting with children of nodeId
  const writeLine = (nodeId: string, forceNumber: boolean) => {
    let node = opening.nodes[nodeId];
    let force = forceNumber;
    while (node.children.length) {
      const [main, ...alts] = node.children;
      const m = opening.nodes[main];
      out.push(numFor(node.fen, force) + m.san);
      if (m.comment) out.push(`{${escapeComment(m.comment)}}`);
      for (const a of alts) {
        const an = opening.nodes[a];
        const parts: string[] = [];
        parts.push(numFor(node.fen, true) + an.san);
        if (an.comment) parts.push(`{${escapeComment(an.comment)}}`);
        out.push('(' + parts.join(' '));
        writeLine(a, true);
        out[out.length - 1] += ')';
      }
      force = alts.length > 0 || !!m.comment;
      node = m;
    }
  };
  writeLine(opening.rootId, true);
  out.push('*');
  const movetext = wrap(out.join(' '), 80);
  return headers.map(([k, v]) => `[${k} "${v.replace(/"/g, '\\"')}"]`).join('\n') + '\n\n' + movetext + '\n';
}

function wrap(text: string, width: number): string {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (line && line.length + w.length + 1 > width) {
      lines.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) lines.push(line);
  return lines.join('\n');
}
