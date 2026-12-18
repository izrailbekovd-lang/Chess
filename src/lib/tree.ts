import { Chess } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type Side = 'w' | 'b';

export interface MoveNode {
  id: string;
  /** SAN of the move leading to this node; empty for root */
  san: string;
  /** UCI of the move leading to this node (e.g. e2e4, e7e8q) */
  uci: string;
  /** FEN after the move */
  fen: string;
  parent: string | null;
  children: string[];
  comment?: string;
  /** marked by the user as a favourite position */
  favorite?: boolean;
  /** library entries ending at this node (library trees only, not stored) */
  entries?: number[];
}

export interface Opening {
  id: string;
  name: string;
  side: Side;
  description?: string;
  rootId: string;
  nodes: Record<string, MoveNode>;
  createdAt: number;
  updatedAt: number;
  builtin?: boolean;
  /** temporary tree built from the opening library (not part of the repertoire) */
  library?: boolean;
  /** library group the opening was added from */
  libraryGroup?: string;
}

let counter = 0;
export function uid(prefix = 'n'): string {
  counter = (counter + 1) % 1e6;
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${counter.toString(36)}`;
}

export function createOpening(name: string, side: Side, startFen = START_FEN): Opening {
  const rootId = uid();
  const now = Date.now();
  return {
    id: uid('o'),
    name,
    side,
    rootId,
    nodes: { [rootId]: { id: rootId, san: '', uci: '', fen: startFen, parent: null, children: [] } },
    createdAt: now,
    updatedAt: now,
  };
}

export function turnOf(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** Ply number of the move leading to a position (fullmove counter based). */
export function moveLabel(fenBefore: string): string {
  const parts = fenBefore.split(' ');
  const num = parts[5] ?? '1';
  return parts[1] === 'w' ? `${num}.` : `${num}...`;
}

/**
 * Adds a move (SAN or {from,to,promotion}) as child of parentId; returns existing
 * child id if the move already exists. Mutates opening.nodes. Returns null if illegal.
 */
export function addMove(
  opening: Opening,
  parentId: string,
  move: string | { from: string; to: string; promotion?: string },
): string | null {
  const parent = opening.nodes[parentId];
  if (!parent) return null;
  const chess = new Chess(parent.fen);
  let res;
  try {
    res = chess.move(move);
  } catch {
    return null;
  }
  if (!res) return null;
  const uci = res.from + res.to + (res.promotion ?? '');
  const existing = parent.children.find((c) => opening.nodes[c].uci === uci);
  if (existing) return existing;
  const id = uid();
  opening.nodes[id] = { id, san: res.san, uci, fen: chess.fen(), parent: parentId, children: [] };
  parent.children.push(id);
  return id;
}

export function pathTo(opening: Opening, nodeId: string): string[] {
  const path: string[] = [];
  let cur: string | null = nodeId;
  while (cur) {
    path.unshift(cur);
    cur = opening.nodes[cur]?.parent ?? null;
  }
  return path;
}

/** Removes node and its subtree. */
export function deleteSubtree(opening: Opening, nodeId: string): void {
  const node = opening.nodes[nodeId];
  if (!node || !node.parent) return;
  const parent = opening.nodes[node.parent];
  parent.children = parent.children.filter((c) => c !== nodeId);
  const stack = [nodeId];
  while (stack.length) {
    const id = stack.pop()!;
    stack.push(...(opening.nodes[id]?.children ?? []));
    delete opening.nodes[id];
  }
}

/** Moves child to the first position (main line). */
export function promoteVariation(opening: Opening, nodeId: string): void {
  const node = opening.nodes[nodeId];
  if (!node?.parent) return;
  const parent = opening.nodes[node.parent];
  parent.children = [nodeId, ...parent.children.filter((c) => c !== nodeId)];
}

export function leaves(opening: Opening): string[] {
  const out: string[] = [];
  const stack = [opening.rootId];
  while (stack.length) {
    const id = stack.pop()!;
    const n = opening.nodes[id];
    if (!n) continue;
    if (n.children.length === 0) {
      if (id !== opening.rootId) out.push(id);
    } else stack.push(...n.children);
  }
  return out;
}

/** Nodes where it is the trainee's turn and there's at least one move to find. */
export function trainablePositions(opening: Opening): string[] {
  return Object.values(opening.nodes)
    .filter((n) => n.children.length > 0 && turnOf(n.fen) === opening.side)
    .map((n) => n.id);
}

export function mainLine(opening: Opening, fromId = opening.rootId): string[] {
  const out = [fromId];
  let cur = opening.nodes[fromId];
  while (cur && cur.children.length) {
    cur = opening.nodes[cur.children[0]];
    out.push(cur.id);
  }
  return out;
}

export function cloneOpening(o: Opening): Opening {
  return JSON.parse(JSON.stringify(o));
}

/** Merge the tree of `src` into `dst` (by moves). Comments are kept if dst has none. */
export function mergeInto(dst: Opening, src: Opening): void {
  const walk = (srcId: string, dstId: string) => {
    const s = src.nodes[srcId];
    for (const cid of s.children) {
      const c = src.nodes[cid];
      const nid = addMove(dst, dstId, { from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] });
      if (!nid) continue;
      if (c.comment && !dst.nodes[nid].comment) dst.nodes[nid].comment = c.comment;
      walk(cid, nid);
    }
  };
  walk(src.rootId, dst.rootId);
}
