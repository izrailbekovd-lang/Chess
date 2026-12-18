import { buildTree, type Library } from './library';
import { getState, saveOpening } from './store';
import { addMove, cloneOpening, createOpening, mergeInto, uid, type Opening, type Side } from './tree';

export interface AddResult {
  openingId: string;
  created: boolean;
  /** nodes added to the repertoire */
  added: number;
}

/** The repertoire opening that collects lines of a library group for a side, if it exists. */
export function findGroupOpening(groupId: string, side: Side): Opening | undefined {
  return Object.values(getState().openings).find((o) => o.libraryGroup === groupId && o.side === side);
}

/** Adds library lines to the repertoire: merged into the opening of the same group and side, or a new opening. */
export function addLibraryLines(lib: Library, entryIds: number[], side: Side, name: string, groupId: string, targetId?: string): AddResult {
  const tree = buildTree(lib, entryIds, name, side);
  return addTree(tree, side, name, groupId, targetId);
}

/** Adds the moves of an opening tree (e.g. one line from study) to the repertoire. */
export function addTree(tree: Opening, side: Side, name: string, groupId?: string, targetId?: string): AddResult {
  const existing = targetId ? getState().openings[targetId] : groupId ? findGroupOpening(groupId, side) : undefined;
  const target = existing ? cloneOpening(existing) : { ...createOpening(name, side), libraryGroup: groupId };
  const before = Object.keys(target.nodes).length;
  // library labels (ECO and name) are verified data and are kept as comments
  for (const n of Object.values(tree.nodes)) delete n.entries;
  mergeInto(target, tree);
  const added = Object.keys(target.nodes).length - before;
  if (!existing) target.id = uid('o');
  saveOpening(target);
  return { openingId: target.id, created: !existing, added };
}

/** A single line (SAN list from the start position) as a tree. */
export function lineTree(sans: string[], side: Side, name: string): Opening {
  const o = createOpening(name, side);
  let cur = o.rootId;
  for (const san of sans) {
    const next = addMove(o, cur, san);
    if (!next) break;
    cur = next;
  }
  return o;
}
