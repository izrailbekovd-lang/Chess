/**
 * Training logic shared by all modes (pure functions, no UI).
 */
import type { RepMove } from './repertoire';
import type { Card } from './srs';
import { isDue, isWeak } from './srs';
import { pathTo, turnOf, type Opening, type Side } from './tree';

/**
 * How the opponent chooses among prepared replies:
 *  - random: uniformly at random among the prepared moves (no popularity data is used);
 *  - weak:   branches with positions you got wrong, that are due or not yet trained are chosen more often.
 */
export type OpponentMode = 'random' | 'weak';

/** A training scope: an opening tree, optionally narrowed to the subtree of one node (a variation or group). */
export interface Scope {
  opening: Opening;
  side: Side;
  focus?: string;
  /** ancestors of focus, inclusive */
  focusPath?: Set<string>;
}

export function makeScope(opening: Opening, side: Side, focus?: string): Scope {
  const f = focus && opening.nodes[focus] && focus !== opening.rootId ? focus : undefined;
  return { opening, side, focus: f, focusPath: f ? new Set(pathTo(opening, f)) : undefined };
}

/** Children of nodeId that lie inside the scope. */
export function allowedChildren(scope: Scope, nodeId: string): string[] {
  const n = scope.opening.nodes[nodeId];
  if (!n) return [];
  if (!scope.focus || isInsideFocus(scope, nodeId)) return n.children;
  // on the way to the chosen variation: only the move that leads to it
  if (scope.focusPath?.has(nodeId)) return n.children.filter((c) => scope.focusPath!.has(c));
  return [];
}

/** nodeId is the focus node or one of its descendants */
function isInsideFocus(scope: Scope, nodeId: string): boolean {
  let cur: string | null = nodeId;
  while (cur) {
    if (cur === scope.focus) return true;
    cur = scope.opening.nodes[cur]?.parent ?? null;
  }
  return false;
}

export type MoveCheck =
  | { kind: 'correct'; child: string }
  /** in the tree, but outside the chosen variation */
  | { kind: 'outOfScope'; child: string }
  /** not in this tree, but prepared for the same position elsewhere in the repertoire (transposition) */
  | { kind: 'transposition'; san: string }
  /** legal, but not in the repertoire */
  | { kind: 'wrong' };

function matchChild(o: Opening, ids: string[], uci: string): string | undefined {
  const exact = ids.find((c) => o.nodes[c].uci === uci);
  if (exact) return exact;
  // promotion piece not chosen: accept the first matching
  return uci.length === 4 ? ids.find((c) => o.nodes[c].uci.slice(0, 4) === uci) : undefined;
}

export function checkUserMove(scope: Scope, nodeId: string, uci: string, repMoves?: RepMove[]): MoveCheck {
  const o = scope.opening;
  const node = o.nodes[nodeId];
  const allowed = allowedChildren(scope, nodeId);
  const c = matchChild(o, allowed, uci);
  if (c) return { kind: 'correct', child: c };
  const other = matchChild(o, node.children, uci);
  if (other) return { kind: 'outOfScope', child: other };
  const rep = repMoves?.find((m) => m.uci === uci || (uci.length === 4 && m.uci.slice(0, 4) === uci));
  if (rep) return { kind: 'transposition', san: rep.san };
  return { kind: 'wrong' };
}

/** Weight of each subtree for the 'weak' opponent mode: positions with mistakes count most, then due and new ones. */
export function needWeights(scope: Scope, cardOf: (nodeId: string) => Card | undefined, now = Date.now()): Record<string, number> {
  const o = scope.opening;
  const memo: Record<string, number> = {};
  const visit = (id: string): number => {
    const n = o.nodes[id];
    let w = 0;
    if (n.children.length && turnOf(n.fen) === scope.side) {
      const c = cardOf(id);
      w += !c ? 2 : isWeak(c) ? 4 : isDue(c, now) ? 2 : 0.25;
    }
    for (const ch of n.children) w += visit(ch);
    memo[id] = w;
    return w;
  };
  visit(o.rootId);
  return memo;
}

/** Ends of the lines inside the scope: the positions where a training line stops. */
export function scopeLeaves(scope: Scope): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    const kids = allowedChildren(scope, id);
    if (!kids.length) {
      if (id !== scope.opening.rootId) out.push(id);
      return;
    }
    kids.forEach(walk);
  };
  walk(scope.opening.rootId);
  return out;
}

/** Number of line ends under nodeId (inside the scope) that are not in `played`. */
export function unplayedUnder(scope: Scope, nodeId: string, played: ReadonlySet<string>): number {
  const kids = allowedChildren(scope, nodeId);
  if (!kids.length) return played.has(nodeId) ? 0 : 1;
  return kids.reduce((a, k) => a + unplayedUnder(scope, k, played), 0);
}

/**
 * Opponent reply. With `played` (line ends already trained in this session) the opponent
 * steers towards lines that have not been played yet: only replies that still lead to such lines are
 * considered; among them 'random' picks uniformly, 'weak' uses the need weights.
 */
export function chooseOpponent(
  scope: Scope,
  nodeId: string,
  mode: OpponentMode,
  weights?: Record<string, number>,
  rnd = Math.random,
  played?: ReadonlySet<string>,
): string | null {
  let kids = allowedChildren(scope, nodeId);
  if (!kids.length) return null;
  if (played) {
    const fresh = kids.filter((k) => unplayedUnder(scope, k, played) > 0);
    if (fresh.length) kids = fresh;
  }
  const ws = mode === 'weak' && weights ? kids.map((k) => (weights[k] ?? 0) + 0.1) : kids.map(() => 1);
  const total = ws.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < kids.length; i++) {
    r -= ws[i];
    if (r < 0) return kids[i];
  }
  return kids[kids.length - 1];
}

/** Prepared moves for the user, the ones leading to lines not yet played first (for hints). */
export function orderByFresh(scope: Scope, kids: string[], played: ReadonlySet<string>): string[] {
  const f = new Map(kids.map((k) => [k, unplayedUnder(scope, k, played)]));
  return [...kids].sort((a, b) => Number(f.get(b)! > 0) - Number(f.get(a)! > 0));
}

/** Staged hint: 1 = which piece moves, 2 = target square, 3 = the full move. */
export type HintStage = 0 | 1 | 2 | 3;

export interface HintInfo {
  pieces: string[];
  from: string[];
  to: string[];
  moves: { from: string; to: string; san: string }[];
}

export function hintInfo(o: Opening, ids: string[]): HintInfo {
  const kids = ids.map((c) => o.nodes[c]);
  const piece = (san: string) => (/^[NBRQK]/.test(san) ? san[0] : san.startsWith('O-O') ? 'O' : 'P');
  return {
    pieces: [...new Set(kids.map((k) => piece(k.san)))],
    from: [...new Set(kids.map((k) => k.uci.slice(0, 2)))],
    to: [...new Set(kids.map((k) => k.uci.slice(2, 4)))],
    moves: kids.map((k) => ({ from: k.uci.slice(0, 2), to: k.uci.slice(2, 4), san: k.san })),
  };
}

/** Grade of a position from what happened while answering. */
export function gradeOf(mistakes: number, hintStage: HintStage): 'good' | 'hint' | 'fail' {
  if (mistakes > 0 || hintStage >= 3) return 'fail';
  if (hintStage > 0) return 'hint';
  return 'good';
}

export interface VariationOption {
  id: string;
  depth: number;
  label: string;
  lines: number;
}

/** Variations to choose from: every node right after a branching point, labelled with its moves. */
export function variationOptions(o: Opening, limit = 200): VariationOption[] {
  const out: VariationOption[] = [];
  const leavesUnder = (id: string): number => {
    const n = o.nodes[id];
    return n.children.length ? n.children.reduce((a, c) => a + leavesUnder(c), 0) : 1;
  };
  const sanPath = (id: string) => {
    const p = pathTo(o, id).slice(1);
    return p
      .map((x) => {
        const n = o.nodes[x];
        const parent = o.nodes[n.parent!];
        const num = parent.fen.split(' ')[5];
        return turnOf(parent.fen) === 'w' ? `${num}. ${n.san}` : n.san;
      })
      .join(' ');
  };
  const walk = (id: string, depth: number) => {
    if (out.length >= limit) return;
    const n = o.nodes[id];
    // follow single-child chains, then list each branch
    let cur = n;
    while (cur.children.length === 1) cur = o.nodes[cur.children[0]];
    if (cur.children.length < 2) return;
    for (const c of cur.children) {
      if (out.length >= limit) return;
      out.push({ id: c, depth, label: sanPath(c), lines: leavesUnder(c) });
      walk(c, depth + 1);
    }
  };
  walk(o.rootId, 0);
  return out;
}

/** Text of a path of moves: "1. e4 c5 2. Nf3" */
export function pathText(o: Opening, nodeId: string): string {
  const parts: string[] = [];
  const path = pathTo(o, nodeId).slice(1);
  path.forEach((id, i) => {
    const n = o.nodes[id];
    const p = o.nodes[n.parent!];
    const num = p.fen.split(' ')[5];
    if (turnOf(p.fen) === 'w') parts.push(`${num}. ${n.san}`);
    else parts.push(i === 0 ? `${num}… ${n.san}` : n.san);
  });
  return parts.join(' ');
}
