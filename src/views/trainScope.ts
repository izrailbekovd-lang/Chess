import { buildTree, groupEntries, groupTitle, useLibrary, type LibGroup, type Library } from '../lib/library';
import { useStore } from '../lib/store';
import type { Opening, Side } from '../lib/tree';
import { openingName, useLang } from '../i18n';

const treeCache = new Map<string, Opening>();

/** Library tree of a group (optionally one first-level variation), cached per session. */
export function libraryTree(lib: Library, g: LibGroup, branch?: string): Opening {
  const id = `lib:${g.id}${branch ? ':' + branch : ''}`;
  let tree = treeCache.get(id);
  if (!tree) {
    tree = buildTree(lib, groupEntries(lib, g, branch), groupTitle(g, 'en'), g.side ?? 'w', id);
    treeCache.set(id, tree);
  }
  return tree;
}

export interface TrainTree {
  status: 'ok' | 'loading' | 'missing';
  source: 'rep' | 'lib';
  tree?: Opening;
  side: Side;
  title: string;
  /** repertoire opening id, or library group id */
  refId?: string;
  group?: LibGroup;
  lib?: Library | null;
}

/** Resolves ?src=rep&o=<id> or ?src=lib&g=<group>[&b=<branch>][&side=w|b] to a tree. */
export function useTrainTree(query: URLSearchParams): TrainTree {
  const src = query.get('src') === 'lib' ? 'lib' : 'rep';
  const openingId = query.get('o') ?? '';
  const opening = useStore((s) => s.openings[openingId]);
  const lib = useLibrary();
  const lang = useLang();
  const sideQ = query.get('side');
  if (src === 'rep') {
    if (!opening) return { status: 'missing', source: 'rep', side: 'w', title: '' };
    return { status: 'ok', source: 'rep', tree: opening, side: opening.side, title: openingName(opening, lang), refId: opening.id };
  }
  if (!lib) return { status: 'loading', source: 'lib', side: 'w', title: '', lib };
  const g = lib.groupById.get(query.get('g') ?? '');
  if (!g) return { status: 'missing', source: 'lib', side: 'w', title: '', lib };
  const side: Side = sideQ === 'b' ? 'b' : sideQ === 'w' ? 'w' : g.side ?? 'w';
  const tree = libraryTree(lib, g, query.get('b') ?? undefined);
  return { status: 'ok', source: 'lib', tree: { ...tree, side }, side, title: groupTitle(g, lang), refId: g.id, group: g, lib };
}
