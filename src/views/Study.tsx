import { useEffect, useState } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveTree from '../components/MoveTree';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { saveOpening, useStore } from '../lib/store';
import { addMove, cloneOpening, deleteSubtree, mainLine, pathTo, promoteVariation, turnOf } from '../lib/tree';
import { matchesQuery, nodeComment, openingDesc, openingName, useLang, useT, type Dict } from '../i18n';

type StudyMsg = { k: 'added' | 'addedMove'; san: string } | { k: 'deleted' | 'promoted' } | null;

function studyMsgText(t: Dict, m: NonNullable<StudyMsg>): string {
  if (m.k === 'added') return t.addedVariation(m.san);
  if (m.k === 'addedMove') return t.addedMove(m.san);
  return m.k === 'deleted' ? t.variationDeleted : t.variationPromoted;
}

export default function Study({ openingId }: { openingId?: string }) {
  const openings = useStore((s) => s.openings);
  const settings = useStore((s) => s.settings);
  const t = useT();
  const lang = useLang();
  const opening = openingId ? openings[openingId] : undefined;
  const [current, setCurrent] = useState<string>(opening?.rootId ?? '');
  const [flipped, setFlipped] = useState(false);
  const [msg, setMsg] = useState<StudyMsg>(null);

  useEffect(() => {
    if (opening) {
      setCurrent(opening.rootId);
      setFlipped(opening.side === 'b');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openingId]);

  const node = opening?.nodes[current] ?? (opening ? opening.nodes[opening.rootId] : undefined);

  useEffect(() => {
    if (!opening || !node) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return;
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

  if (!opening || !node) {
    return <StudyPicker />;
  }

  const onMove = (m: BoardMove): boolean => {
    const existing = node.children.find((c) => opening.nodes[c].uci.slice(0, 4) === m.from + m.to);
    if (existing) {
      setCurrent(existing);
      playSound(opening.nodes[existing].san.includes('x') ? 'capture' : 'move', settings.sound);
      return true;
    }
    const copy = cloneOpening(opening);
    const id = addMove(copy, node.id, m);
    if (!id) return false;
    saveOpening(copy);
    setCurrent(id);
    setMsg({ k: node.children.length ? 'added' : 'addedMove', san: copy.nodes[id].san });
    playSound(copy.nodes[id].san.includes('x') ? 'capture' : 'move', settings.sound);
    return true;
  };

  const setComment = (text: string) => {
    const copy = cloneOpening(opening);
    copy.nodes[node.id].comment = text || undefined;
    saveOpening(copy);
  };

  const removeCurrent = () => {
    if (!node.parent) return;
    const count = countSubtree(opening, node.id);
    if (!confirm(t.confirmDeleteMove(node.san, count))) return;
    const copy = cloneOpening(opening);
    const parent = node.parent;
    deleteSubtree(copy, node.id);
    saveOpening(copy);
    setCurrent(parent);
    setMsg({ k: 'deleted' });
  };

  const promote = () => {
    const copy = cloneOpening(opening);
    // promote every ancestor so the current line becomes the main line
    for (const id of pathTo(copy, node.id).slice(1)) promoteVariation(copy, id);
    saveOpening(copy);
    setMsg({ k: 'promoted' });
  };

  const parent = node.parent ? opening.nodes[node.parent] : null;
  const isMain = pathTo(opening, node.id).every((id) => {
    const n = opening.nodes[id];
    return !n.parent || opening.nodes[n.parent].children[0] === id;
  });
  const moveTitle = parent
    ? `${parent.fen.split(' ')[5]}${turnOf(parent.fen) === 'w' ? '.' : '…'} ${node.san}`
    : '';
  const lastMove: [string, string] | null = node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null;
  const toMove = turnOf(node.fen);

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
          lastMove={lastMove}
        />
        <div className="nav-bar">
          <button className="btn icon" title={t.navStart} aria-label={t.navStart} onClick={() => setCurrent(opening.rootId)}>⏮</button>
          <button className="btn icon" title={t.navBack} aria-label={t.navBack} onClick={() => node.parent && setCurrent(node.parent)} disabled={!node.parent}>◀</button>
          <button className="btn icon" title={t.navForward} aria-label={t.navForward} onClick={() => node.children[0] && setCurrent(node.children[0])} disabled={!node.children.length}>▶</button>
          <button className="btn icon" title={t.navEnd} aria-label={t.navEnd} onClick={() => setCurrent(mainLine(opening, node.id).at(-1)!)} disabled={!node.children.length}>⏭</button>
          <button className="btn icon" title={t.flipBoard} aria-label={t.flipBoard} onClick={() => setFlipped((f) => !f)}>⇅</button>
        </div>
      </section>
      <section className="panel-col">
        <div className="panel">
          <div className="panel-title">
            <div>
              <div className="eyebrow">{t.studyMode}</div>
              <h2 className="ellipsis">{openingName(opening, lang)}</h2>
            </div>
            <span className={`badge side-${opening.side}`}>{opening.side === 'w' ? t.forWhite : t.forBlack}</span>
          </div>
          <p className="muted small study-help">{t.studyHelp}</p>

          {msg && (
            <div className="feedback fb-ok" onAnimationEnd={() => undefined}>
              {studyMsgText(t, msg)}
            </div>
          )}

          <div className="section-label">{t.continuations}</div>
          <div className="row gap wrap">
            {node.children.length ? (
              node.children.map((c, i) => (
                <button key={c} className={`chip ${i === 0 ? 'main' : ''}`} onClick={() => setCurrent(c)}>
                  {opening.nodes[c].san}
                  {i === 0 && node.children.length > 1 ? <small> {t.mainLabel}</small> : null}
                </button>
              ))
            ) : (
              <span className="muted small">{t.endOfLine}</span>
            )}
          </div>

          <div className="section-label">{t.moveTree}</div>
          <MoveTree opening={opening} current={node.id} onSelect={(id) => { setCurrent(id); setMsg(null); }} />

          <label className="section-label" htmlFor="comment">{parent ? t.commentForMove(moveTitle) : t.commentForStart}</label>
          <CommentBox key={node.id + lang} value={nodeComment(opening, node.id, lang) ?? ''} onSave={setComment} />

          <div className="row gap wrap">
            {node.parent && !isMain && <button className="btn" onClick={promote}>{t.makeMain}</button>}
            {node.parent && <button className="btn danger-ghost" onClick={removeCurrent}>{t.deleteMove}</button>}
            <button className="btn primary" onClick={() => navigate(`train/o/${opening.id}?side=${opening.side}`)}>{t.trainBtn}</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function countSubtree(o: { nodes: Record<string, { children: string[] }> }, id: string): number {
  let n = 0;
  const st = [id];
  while (st.length) {
    const x = st.pop()!;
    n++;
    st.push(...o.nodes[x].children);
  }
  return n;
}

function CommentBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => {
    if (v === value) return;
    const t = setTimeout(() => onSave(v.trim()), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <textarea
      id="comment"
      className="input textarea"
      rows={3}
      placeholder={useT().commentPlaceholder}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v.trim())}
    />
  );
}

function StudyPicker() {
  const t = useT();
  const lang = useLang();
  const openings = useStore((s) => s.openings);
  const [q, setQ] = useState('');
  const list = Object.values(openings)
    .filter((o) => matchesQuery(o, q, lang))
    .sort((a, b) => openingName(a, lang).localeCompare(openingName(b, lang), t.locale));
  return (
    <div className="page">
      <div className="row gap between wrap section-head">
        <h1>{t.studyTitle}</h1>
        <input className="input search" placeholder={t.searchPlaceholder} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="opening-grid">
        {list.map((o) => (
          <button key={o.id} className="card opening-card clickable" onClick={() => navigate(`study/${o.id}`)}>
            <div className="row gap">
              <span className={`side-dot ${o.side}`} />
              <h3 className="ellipsis">{openingName(o, lang)}</h3>
            </div>
            {o.description && <p className="muted small clamp2">{openingDesc(o, lang)}</p>}
          </button>
        ))}
      </div>
    </div>
  );
}
