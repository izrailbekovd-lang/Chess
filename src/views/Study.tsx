import { useEffect, useMemo, useState } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveTree from '../components/MoveTree';
import { Empty, Loading, Modal, SideBadge, SidePicker } from '../components/ui';
import { buildTree, groupEntries, groupTitle, useLibrary } from '../lib/library';
import { repIndex, transpositions } from '../lib/repertoire';
import { addTree } from '../lib/repertoireActions';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { saveOpening, useStore } from '../lib/store';
import { pathText } from '../lib/trainer';
import { addMove, cloneOpening, createOpening, deleteSubtree, mainLine, pathTo, promoteVariation, turnOf, type Opening, type Side } from '../lib/tree';
import { nodeComment, openingName, useLang, useT, type Dict } from '../i18n';

type StudyMsg = { k: 'added' | 'addedMove' | 'explore'; san: string } | { k: 'deleted' | 'promoted' | 'illegal' } | { k: 'saved'; added: number; id: string } | null;

function studyMsgText(t: Dict, m: NonNullable<StudyMsg>): string {
  switch (m.k) {
    case 'added':
      return t.addedVariation(m.san);
    case 'addedMove':
      return t.addedMove(m.san);
    case 'explore':
      return t.exploreMove(m.san);
    case 'deleted':
      return t.variationDeleted;
    case 'promoted':
      return t.variationPromoted;
    case 'illegal':
      return t.illegalMove;
    case 'saved':
      return m.added ? t.lineSaved(m.added) : t.alreadyInRepertoire;
  }
}

function countSubtree(o: Opening, id: string): number {
  let n = 0;
  const st = [id];
  while (st.length) {
    const x = st.pop()!;
    n++;
    st.push(...o.nodes[x].children);
  }
  return n;
}

/** Modal to save the current line of a library tree into the repertoire. */
function SaveLineModal({ tree, nodeId, defaultSide, groupId, name, onClose, onSaved }: { tree: Opening; nodeId: string; defaultSide: Side; groupId?: string; name: string; onClose: () => void; onSaved: (id: string, added: number) => void }) {
  const t = useT();
  const lang = useLang();
  const openings = useStore((s) => s.openings);
  const [side, setSide] = useState<Side>(defaultSide);
  const candidates = Object.values(openings).filter((o) => o.side === side && o.nodes[o.rootId].fen === tree.nodes[tree.rootId].fen);
  const preferred = candidates.find((o) => groupId && o.libraryGroup === groupId);
  const [target, setTarget] = useState<string>(preferred?.id ?? 'new');
  const [newName, setNewName] = useState(name);
  useEffect(() => setTarget(preferred?.id ?? 'new'), [side]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    // copy only the path root → nodeId
    const line = createOpening(newName, side, tree.nodes[tree.rootId].fen);
    let cur = line.rootId;
    for (const id of pathTo(tree, nodeId).slice(1)) {
      const n = tree.nodes[id];
      const next = addMove(line, cur, { from: n.uci.slice(0, 2), to: n.uci.slice(2, 4), promotion: n.uci[4] });
      if (!next) break;
      if (n.comment && tree.library) line.nodes[next].comment = n.comment;
      cur = next;
    }
    const r = addTree(line, side, newName.trim() || name, target === 'new' ? groupId : undefined, target === 'new' ? undefined : target);
    onSaved(r.openingId, r.added);
  };

  return (
    <Modal title={t.saveLineTitle} onClose={onClose}>
      <div className="form">
        <p className="mono small">{pathText(tree, nodeId) || t.treeStart}</p>
        <label>
          {t.iPlay}
          <SidePicker value={side} onChange={setSide} />
        </label>
        <label>
          {t.saveInto}
          <select className="input" value={target} onChange={(e) => setTarget(e.target.value)} data-testid="save-target">
            <option value="new">{t.newOpeningOption}</option>
            {candidates.map((o) => (
              <option key={o.id} value={o.id}>{openingName(o, lang)}</option>
            ))}
          </select>
        </label>
        {target === 'new' && (
          <label>
            {t.nameLabel}
            <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} />
          </label>
        )}
        <div className="row gap end">
          <button className="btn ghost" onClick={onClose}>{t.cancel}</button>
          <button className="btn primary" onClick={save} data-testid="confirm-save-line">{t.save}</button>
        </div>
      </div>
    </Modal>
  );
}

interface ViewProps {
  opening: Opening;
  /** repertoire openings are edited in place; library trees are read-only (own moves are kept only for viewing) */
  editable: boolean;
  initialNode?: string;
  title: string;
  subtitle?: string;
  groupId?: string;
  onExplore?: (o: Opening) => void;
}

function StudyBoard({ opening, editable, initialNode, title, subtitle, groupId, onExplore }: ViewProps) {
  const settings = useStore((s) => s.settings);
  const openings = useStore((s) => s.openings);
  const t = useT();
  const lang = useLang();
  const [current, setCurrent] = useState<string>(initialNode && opening.nodes[initialNode] ? initialNode : opening.rootId);
  const [flipped, setFlipped] = useState(opening.side === 'b');
  const [msg, setMsg] = useState<StudyMsg>(null);
  const [saving, setSaving] = useState(false);

  const node = opening.nodes[current] ?? opening.nodes[opening.rootId];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.tagName === 'SELECT')) return;
      if (e.key === 'ArrowLeft' && node.parent) setCurrent(node.parent);
      else if (e.key === 'ArrowRight' && node.children[0]) setCurrent(node.children[0]);
      else if (e.key === 'Home') setCurrent(opening.rootId);
      else if (e.key === 'End') setCurrent(mainLine(opening, node.id).at(-1)!);
      else if (e.key === 'f') setFlipped((f) => !f);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opening, node]);

  const go = (id: string) => {
    setCurrent(id);
    setMsg(null);
  };

  const onMove = (m: BoardMove): boolean => {
    const uci = m.from + m.to + (m.promotion ?? '');
    const existing = node.children.find((c) => opening.nodes[c].uci === uci || (!m.promotion && opening.nodes[c].uci.slice(0, 4) === uci));
    if (existing) {
      go(existing);
      playSound(opening.nodes[existing].san.includes('x') ? 'capture' : 'move', settings.sound);
      return true;
    }
    const copy = cloneOpening(opening);
    const id = addMove(copy, node.id, m);
    if (!id) return false;
    playSound(copy.nodes[id].san.includes('x') ? 'capture' : 'move', settings.sound);
    if (editable) {
      saveOpening(copy);
      setMsg({ k: node.children.length ? 'added' : 'addedMove', san: copy.nodes[id].san });
    } else {
      onExplore?.(copy);
      setMsg({ k: 'explore', san: copy.nodes[id].san });
    }
    setCurrent(id);
    return true;
  };

  const setComment = (text: string) => {
    const copy = cloneOpening(opening);
    copy.nodes[node.id].comment = text || undefined;
    saveOpening(copy);
  };

  const toggleFavorite = () => {
    const copy = cloneOpening(opening);
    copy.nodes[node.id].favorite = copy.nodes[node.id].favorite ? undefined : true;
    saveOpening(copy);
  };

  const removeCurrent = () => {
    if (!node.parent) return;
    if (!confirm(t.confirmDeleteMove(node.san, countSubtree(opening, node.id)))) return;
    const copy = cloneOpening(opening);
    const parent = node.parent;
    deleteSubtree(copy, node.id);
    saveOpening(copy);
    setCurrent(parent);
    setMsg({ k: 'deleted' });
  };

  const promote = () => {
    const copy = cloneOpening(opening);
    for (const id of pathTo(copy, node.id).slice(1)) promoteVariation(copy, id);
    saveOpening(copy);
    setMsg({ k: 'promoted' });
  };

  const idx = repIndex(openings);
  const transp = useMemo(() => {
    if (!editable) return [];
    return transpositions(idx, opening.id, node.id, (r) => {
      const o = openings[r.o];
      return o ? pathTo(o, r.n).map((id) => o.nodes[id].uci) : null;
    }).filter((r) => openings[r.o]);
  }, [editable, idx, opening.id, node.id, openings]);

  const parent = node.parent ? opening.nodes[node.parent] : null;
  const isMain = pathTo(opening, node.id).every((id) => {
    const n = opening.nodes[id];
    return !n.parent || opening.nodes[n.parent].children[0] === id;
  });
  const moveTitle = parent ? `${parent.fen.split(' ')[5]}${turnOf(parent.fen) === 'w' ? '.' : '…'} ${node.san}` : '';
  const lastMove: [string, string] | null = node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null;
  const toMove = turnOf(node.fen);
  const myTurnNoMove = editable && !node.children.length && toMove === opening.side && node.parent;
  const theirTurnNoMove = editable && !node.children.length && toMove !== opening.side && node.parent;
  const comment = nodeComment(opening, node.id, lang);

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${toMove}`} />
          <span className="muted">{toMove === 'w' ? t.whiteToMove : t.blackToMove}</span>
        </div>
        <Board
          id="study-board"
          fen={node.fen}
          orientation={flipped ? 'black' : 'white'}
          movable="both"
          onMove={onMove}
          onIllegal={() => setMsg({ k: 'illegal' })}
          lastMove={lastMove}
        />
        <div className="nav-bar">
          <button className="btn icon" title={t.navStart} aria-label={t.navStart} onClick={() => go(opening.rootId)}>⏮</button>
          <button className="btn icon" title={t.navBack} aria-label={t.navBack} onClick={() => node.parent && go(node.parent)} disabled={!node.parent}>◀</button>
          <button className="btn icon" title={t.navForward} aria-label={t.navForward} onClick={() => node.children[0] && go(node.children[0])} disabled={!node.children.length}>▶</button>
          <button className="btn icon" title={t.navEnd} aria-label={t.navEnd} onClick={() => go(mainLine(opening, node.id).at(-1)!)} disabled={!node.children.length}>⏭</button>
          <button className="btn icon" title={t.flipBoard} aria-label={t.flipBoard} onClick={() => setFlipped((f) => !f)}>⇅</button>
        </div>
      </section>
      <section className="panel-col">
        <div className="panel">
          <div className="panel-title">
            <div className="minw0">
              <div className="eyebrow">{editable ? t.studyMode : t.libraryStudyMode}</div>
              <h2 className="ellipsis">{title}</h2>
              {subtitle && <div className="muted small ellipsis">{subtitle}</div>}
            </div>
            {editable && <SideBadge side={opening.side} />}
          </div>
          <p className="muted small study-help">{editable ? t.studyHelp : t.libraryStudyHelp}</p>

          {msg && <div className={`feedback ${msg.k === 'illegal' ? 'fb-error' : 'fb-ok'}`} role="status">{studyMsgText(t, msg)}</div>}
          {myTurnNoMove && <div className="feedback fb-hint">{t.noPreparedMoveHere}</div>}
          {theirTurnNoMove && <div className="feedback fb-info">{t.noOpponentMoveHere}</div>}

          {!editable && comment && <div className="lib-label">🏷 {comment}</div>}

          <div className="section-label">{t.continuations}</div>
          <div className="row gap wrap">
            {node.children.length ? (
              node.children.map((c, i) => (
                <button key={c} className={`chip ${i === 0 ? 'main' : ''}`} onClick={() => go(c)}>
                  {opening.nodes[c].san}
                  {i === 0 && node.children.length > 1 ? <small> {t.mainLabel}</small> : null}
                </button>
              ))
            ) : (
              <span className="muted small">{editable ? t.endOfLine : t.endOfLibraryLine}</span>
            )}
          </div>

          {transp.length > 0 && (
            <div className="transp small">
              <b>{t.transpositionTitle}</b>
              {transp.slice(0, 5).map((r) => {
                const o = openings[r.o];
                return (
                  <button key={r.o + r.n} className="link" onClick={() => navigate(`study/${r.o}?node=${r.n}`)}>
                    {openingName(o, lang)}: {pathText(o, r.n)}
                  </button>
                );
              })}
            </div>
          )}

          <div className="section-label">{t.moveTree}</div>
          <MoveTree opening={opening} current={node.id} onSelect={go} />

          {editable && (
            <>
              <label className="section-label" htmlFor="comment">{parent ? t.commentForMove(moveTitle) : t.commentForStart}</label>
              <CommentBox key={node.id + lang} value={comment ?? ''} onSave={setComment} />
            </>
          )}

          <div className="row gap wrap">
            {editable ? (
              <>
                {node.parent && (
                  <button className={`btn ${node.favorite ? 'on' : ''}`} onClick={toggleFavorite} aria-pressed={!!node.favorite} data-testid="fav-position">
                    {node.favorite ? `★ ${t.favoritePosition}` : `☆ ${t.favoritePosition}`}
                  </button>
                )}
                {node.parent && !isMain && <button className="btn" onClick={promote}>{t.makeMain}</button>}
                {node.parent && <button className="btn danger-ghost" onClick={removeCurrent}>{t.deleteMove}</button>}
                <button className="btn primary" onClick={() => navigate(`train/line?src=rep&o=${opening.id}${node.parent ? `&node=${node.id}` : ''}`)}>{node.parent ? t.trainFromHere : t.trainBtn}</button>
              </>
            ) : (
              <>
                <button className="btn primary" onClick={() => setSaving(true)} disabled={!node.parent} data-testid="save-line">{t.saveLineToRepertoire}</button>
                {groupId && <button className="btn" onClick={() => navigate(`train/setup?src=lib&g=${groupId}`)}>{t.trainBtn}</button>}
              </>
            )}
          </div>
          {msg?.k === 'saved' && (
            <button className="btn ghost" onClick={() => navigate(`study/${msg.id}`)}>{t.openInRepertoire}</button>
          )}
        </div>
      </section>
      {saving && (
        <SaveLineModal
          tree={opening}
          nodeId={node.id}
          defaultSide={opening.side}
          groupId={groupId}
          name={title}
          onClose={() => setSaving(false)}
          onSaved={(id, added) => {
            setSaving(false);
            setMsg({ k: 'saved', id, added });
          }}
        />
      )}
    </div>
  );
}

function CommentBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const t = useT();
  const [v, setV] = useState(value);
  useEffect(() => {
    if (v === value) return;
    const timer = setTimeout(() => onSave(v.trim()), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <textarea
      id="comment"
      className="input textarea"
      rows={3}
      placeholder={t.commentPlaceholder}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v.trim())}
    />
  );
}

/** Study of a repertoire opening (editable). */
export default function Study({ openingId, nodeId }: { openingId?: string; nodeId?: string }) {
  const opening = useStore((s) => (openingId ? s.openings[openingId] : undefined));
  const t = useT();
  const lang = useLang();
  if (!opening) {
    return (
      <div className="page narrow">
        <Empty icon="📖" title={t.openingNotFound} text={t.openingNotFoundText}>
          <button className="btn primary" onClick={() => navigate('repertoire')}>{t.nav.repertoire}</button>
        </Empty>
      </div>
    );
  }
  return <StudyBoard key={opening.id} opening={opening} editable initialNode={nodeId} title={openingName(opening, lang)} />;
}

/** Study of a library opening: the verified lines as a tree; own moves are shown but not stored unless saved to the repertoire. */
export function LibraryStudy({ groupId, entry, branch }: { groupId: string; entry: string | null; branch: string | null }) {
  const lib = useLibrary();
  const t = useT();
  const lang = useLang();
  const [explored, setExplored] = useState<Opening | null>(null);
  const g = lib?.groupById.get(groupId);
  const tree = useMemo(() => {
    if (!lib || !g) return null;
    return buildTree(lib, groupEntries(lib, g, branch ?? undefined), groupTitle(g, 'en'), g.side ?? 'w', `lib:${g.id}`);
  }, [lib, g, branch]);
  if (!lib) return <div className="page"><Loading /></div>;
  if (!g || !tree) {
    return (
      <div className="page narrow">
        <Empty icon="🔎" title={t.groupNotFound}>
          <button className="btn primary" onClick={() => navigate('library')}>{t.nav.library}</button>
        </Empty>
      </div>
    );
  }
  const e = entry !== null ? lib.entries[Number(entry)] : undefined;
  let start: string | undefined;
  if (e) start = Object.values(tree.nodes).find((n) => n.entries?.includes(e.idx))?.id;
  const shown = explored ?? tree;
  return (
    <StudyBoard
      key={tree.id + (start ?? '')}
      opening={shown}
      editable={false}
      initialNode={start}
      title={groupTitle(g, lang)}
      subtitle={`${g.families.join(' / ')} · ${t.variationsCount(g.entries.length)}`}
      groupId={g.id}
      onExplore={(o) => setExplored(o)}
    />
  );
}
