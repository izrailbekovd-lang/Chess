import { useEffect, useState } from 'react';
import Board, { type BoardMove } from '../components/Board';
import MoveTree from '../components/MoveTree';
import { navigate } from '../lib/router';
import { playSound } from '../lib/sound';
import { saveOpening, useStore } from '../lib/store';
import { addMove, cloneOpening, deleteSubtree, mainLine, pathTo, promoteVariation, turnOf } from '../lib/tree';

export default function Study({ openingId }: { openingId?: string }) {
  const openings = useStore((s) => s.openings);
  const settings = useStore((s) => s.settings);
  const opening = openingId ? openings[openingId] : undefined;
  const [current, setCurrent] = useState<string>(opening?.rootId ?? '');
  const [flipped, setFlipped] = useState(false);
  const [msg, setMsg] = useState('');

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
    setMsg(node.children.length ? `Добавлен новый вариант: ${copy.nodes[id].san}` : `Добавлен ход ${copy.nodes[id].san}`);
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
    if (!confirm(`Удалить ход ${node.san} и все продолжения после него (${count} ход.)?`)) return;
    const copy = cloneOpening(opening);
    const parent = node.parent;
    deleteSubtree(copy, node.id);
    saveOpening(copy);
    setCurrent(parent);
    setMsg('Вариант удалён');
  };

  const promote = () => {
    const copy = cloneOpening(opening);
    // promote every ancestor so the current line becomes the main line
    for (const id of pathTo(copy, node.id).slice(1)) promoteVariation(copy, id);
    saveOpening(copy);
    setMsg('Вариант стал главным');
  };

  const parent = node.parent ? opening.nodes[node.parent] : null;
  const isMain = pathTo(opening, node.id).every((id) => {
    const n = opening.nodes[id];
    return !n.parent || opening.nodes[n.parent].children[0] === id;
  });
  const moveTitle = parent
    ? `${parent.fen.split(' ')[5]}${turnOf(parent.fen) === 'w' ? '.' : '…'} ${node.san}`
    : 'начальной позиции';
  const lastMove: [string, string] | null = node.uci ? [node.uci.slice(0, 2), node.uci.slice(2, 4)] : null;
  const toMove = turnOf(node.fen);

  return (
    <div className="layout">
      <section className="board-col">
        <div className="board-head">
          <span className={`side-dot ${toMove}`} />
          <span className="muted">{toMove === 'w' ? 'Ход белых' : 'Ход чёрных'}</span>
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
          <button className="btn icon" title="В начало" onClick={() => setCurrent(opening.rootId)}>⏮</button>
          <button className="btn icon" title="Назад" onClick={() => node.parent && setCurrent(node.parent)} disabled={!node.parent}>◀</button>
          <button className="btn icon" title="Вперёд" onClick={() => node.children[0] && setCurrent(node.children[0])} disabled={!node.children.length}>▶</button>
          <button className="btn icon" title="В конец" onClick={() => setCurrent(mainLine(opening, node.id).at(-1)!)} disabled={!node.children.length}>⏭</button>
          <button className="btn icon" title="Перевернуть доску" onClick={() => setFlipped((f) => !f)}>⇅</button>
        </div>
      </section>
      <section className="panel-col">
        <div className="panel">
          <div className="panel-title">
            <div>
              <div className="eyebrow">Режим изучения</div>
              <h2 className="ellipsis">{opening.name}</h2>
            </div>
            <span className={`badge side-${opening.side}`}>{opening.side === 'w' ? 'За белых' : 'За чёрных'}</span>
          </div>
          <p className="muted small study-help">Двигайте фигуры, чтобы смотреть продолжения или добавлять новые варианты. Стрелки ← → на клавиатуре листают ходы.</p>

          {msg && (
            <div className="feedback fb-ok" onAnimationEnd={() => undefined}>
              {msg}
            </div>
          )}

          <div className="section-label">Продолжения</div>
          <div className="row gap wrap">
            {node.children.length ? (
              node.children.map((c, i) => (
                <button key={c} className={`chip ${i === 0 ? 'main' : ''}`} onClick={() => setCurrent(c)}>
                  {opening.nodes[c].san}
                  {i === 0 && node.children.length > 1 ? <small> главное</small> : null}
                </button>
              ))
            ) : (
              <span className="muted small">Конец варианта. Сделайте ход на доске, чтобы продолжить его.</span>
            )}
          </div>

          <div className="section-label">Дерево ходов</div>
          <MoveTree opening={opening} current={node.id} onSelect={(id) => { setCurrent(id); setMsg(''); }} />

          <label className="section-label" htmlFor="comment">Комментарий к {parent ? `ходу ${moveTitle}` : moveTitle}</label>
          <CommentBox key={node.id} value={node.comment ?? ''} onSave={setComment} />

          <div className="row gap wrap">
            {node.parent && !isMain && <button className="btn" onClick={promote}>★ Сделать главным</button>}
            {node.parent && <button className="btn danger-ghost" onClick={removeCurrent}>🗑 Удалить ход</button>}
            <button className="btn primary" onClick={() => navigate(`train/o/${opening.id}?side=${opening.side}`)}>▶ Тренировать</button>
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
      placeholder="Идея хода, план, типичная ошибка…"
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v.trim())}
    />
  );
}

function StudyPicker() {
  const openings = useStore((s) => s.openings);
  const [q, setQ] = useState('');
  const list = Object.values(openings)
    .filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return (
    <div className="page">
      <div className="row gap between wrap section-head">
        <h1>Изучение</h1>
        <input className="input search" placeholder="Поиск по названию…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="opening-grid">
        {list.map((o) => (
          <button key={o.id} className="card opening-card clickable" onClick={() => navigate(`study/${o.id}`)}>
            <div className="row gap">
              <span className={`side-dot ${o.side}`} />
              <h3 className="ellipsis">{o.name}</h3>
            </div>
            {o.description && <p className="muted small clamp2">{o.description}</p>}
          </button>
        ))}
      </div>
    </div>
  );
}
