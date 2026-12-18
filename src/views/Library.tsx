import { useRef, useState, type ReactNode } from 'react';
import { downloadText, readFileText, safeFileName } from '../lib/files';
import { exportPgn, parsePgn } from '../lib/pgn';
import { navigate } from '../lib/router';
import { deleteOpening, getState, saveOpening, setState, useStore } from '../lib/store';
import { openingStats } from '../lib/training';
import { createOpening, mergeInto, type Opening, type Side } from '../lib/tree';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between">
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function SidePicker({ value, onChange }: { value: Side; onChange: (s: Side) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Сторона">
      <button type="button" className={value === 'w' ? 'on' : ''} onClick={() => onChange('w')}>♔ За белых</button>
      <button type="button" className={value === 'b' ? 'on' : ''} onClick={() => onChange('b')}>♚ За чёрных</button>
    </div>
  );
}

function EditModal({ opening, onClose }: { opening?: Opening; onClose: () => void }) {
  const [name, setName] = useState(opening?.name ?? '');
  const [side, setSide] = useState<Side>(opening?.side ?? 'w');
  const [desc, setDesc] = useState(opening?.description ?? '');
  const [pgn, setPgn] = useState('');
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Введите название');
    if (opening) {
      saveOpening({ ...opening, name: name.trim(), side, description: desc.trim() || undefined });
      onClose();
      return;
    }
    let o = createOpening(name.trim(), side);
    if (pgn.trim()) {
      const games = parsePgn(pgn, side);
      const errs = games.flatMap((g) => g.errors);
      if (errs.length) return setError('Ошибка в ходах: ' + errs.slice(0, 3).join('; '));
      for (const g of games) mergeInto(o, g.opening);
      if (games[0]) o.nodes[o.rootId].comment = games[0].opening.nodes[games[0].opening.rootId].comment;
    }
    o = { ...o, description: desc.trim() || undefined };
    saveOpening(o);
    onClose();
    navigate(`study/${o.id}`);
  };

  return (
    <Modal title={opening ? 'Изменить дебют' : 'Новый дебют'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Название
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Например: Шотландская партия" autoFocus />
        </label>
        <label>
          Я играю
          <SidePicker value={side} onChange={setSide} />
        </label>
        <label>
          Описание
          <textarea className="input textarea" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Необязательно" />
        </label>
        {!opening && (
          <label>
            Ходы в формате PGN (необязательно)
            <textarea
              className="input textarea mono"
              rows={4}
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              placeholder="1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. d4"
            />
            <small className="muted">Можно оставить пустым и добавить ходы на доске в режиме изучения.</small>
          </label>
        )}
        {error && <div className="feedback fb-error">{error}</div>}
        <div className="row gap end">
          <button type="button" className="btn ghost" onClick={onClose}>Отмена</button>
          <button type="submit" className="btn primary">{opening ? 'Сохранить' : 'Создать'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ImportModal({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [side, setSide] = useState<Side>('w');
  const [merge, setMerge] = useState(false);
  const [name, setName] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (f?: File | null) => {
    if (!f) return;
    const t = await readFileText(f);
    setText(t);
    if (!name) setName(f.name.replace(/\.pgn$/i, ''));
  };

  const doImport = () => {
    const games = parsePgn(text, side).filter((g) => Object.keys(g.opening.nodes).length > 1);
    if (!games.length) {
      setResult({ ok: false, text: 'Не найдено ни одной партии с ходами. Проверьте формат PGN.' });
      return;
    }
    const errors = games.flatMap((g, i) => g.errors.map((e) => `Партия ${i + 1}: ${e}`));
    const created: Opening[] = [];
    if (merge) {
      const o = createOpening(name.trim() || games[0].opening.name, side);
      for (const g of games) mergeInto(o, g.opening);
      created.push(o);
    } else {
      // games with the same name are merged into one opening
      const byName = new Map<string, Opening>();
      for (const g of games) {
        const ex = byName.get(g.opening.name);
        if (ex) mergeInto(ex, g.opening);
        else byName.set(g.opening.name, g.opening);
      }
      created.push(...byName.values());
    }
    setState((s) => ({ ...s, openings: { ...s.openings, ...Object.fromEntries(created.map((o) => [o.id, o])) } }));
    setResult({
      ok: errors.length === 0,
      text: `Импортировано дебютов: ${created.length} (партий: ${games.length}).` + (errors.length ? ` Пропущены ходы с ошибками: ${errors.slice(0, 4).join('; ')}${errors.length > 4 ? '…' : ''}` : ''),
    });
  };

  return (
    <Modal title="Импорт PGN" onClose={onClose}>
      <div className="form">
        <p className="muted small">
          Вставьте текст PGN или выберите файл. Поддерживаются несколько партий, варианты в скобках и комментарии в фигурных скобках.
        </p>
        <textarea
          className="input textarea mono"
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'[Event "Шотландская партия"]\n\n1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 *'}
        />
        <div className="row gap wrap">
          <input ref={fileRef} type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>📂 Выбрать файл</button>
        </div>
        <label>
          Я тренирую сторону
          <SidePicker value={side} onChange={setSide} />
        </label>
        <label className="check">
          <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
          Объединить все партии в один дебют
        </label>
        {merge && (
          <label>
            Название дебюта
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Мой репертуар" />
          </label>
        )}
        {result && <div className={`feedback ${result.ok ? 'fb-ok' : 'fb-error'}`}>{result.text}</div>}
        <div className="row gap end">
          <button type="button" className="btn ghost" onClick={onClose}>{result ? 'Готово' : 'Отмена'}</button>
          <button type="button" className="btn primary" onClick={doImport} disabled={!text.trim()}>Импортировать</button>
        </div>
      </div>
    </Modal>
  );
}

export default function Library() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Opening | 'new' | null>(null);
  const [importing, setImporting] = useState(false);

  const list = Object.values(openings)
    .filter((o) => (o.name + ' ' + (o.description ?? '')).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  const exportAll = () => {
    const all = Object.values(getState().openings).map(exportPgn).join('\n');
    downloadText('debuty.pgn', all, 'application/x-chess-pgn');
  };

  return (
    <div className="page">
      <div className="row gap between wrap section-head">
        <h1>Моя библиотека</h1>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => setEditing('new')}>＋ Новый дебют</button>
          <button className="btn" onClick={() => setImporting(true)}>⬆ Импорт PGN</button>
          <button className="btn" onClick={exportAll} disabled={!list.length}>⬇ Экспорт всех</button>
        </div>
      </div>
      <input className="input search wide" placeholder="Поиск по названию дебюта…" value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="opening-grid">
        {list.map((o) => {
          const st = openingStats(o, cards);
          const pct = st.positions ? Math.round((st.learned / st.positions) * 100) : 0;
          return (
            <div key={o.id} className="card opening-card" data-testid="opening-card">
              <div className="row gap between">
                <div className="row gap minw0">
                  <span className={`side-dot ${o.side}`} title={o.side === 'w' ? 'За белых' : 'За чёрных'} />
                  <h3 className="ellipsis">{o.name}</h3>
                </div>
                <span className={`badge side-${o.side}`}>{o.side === 'w' ? 'Белые' : 'Чёрные'}</span>
              </div>
              {o.description && <p className="muted small clamp2">{o.description}</p>}
              <div className="meta small muted">
                <span>Вариантов: <b>{st.lines}</b></span>
                <span>Выучено: <b>{st.linesLearned}</b></span>
                <span>Позиций: <b>{st.positions}</b></span>
                {st.due > 0 && <span className="due">К повторению: <b>{st.due}</b></span>}
              </div>
              <div className="progress" title={`Выучено позиций: ${pct}%`}>
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="row gap wrap">
                <button className="btn primary" onClick={() => navigate(`train/o/${o.id}?side=${o.side}`)}>▶ Тренировать</button>
                <button className="btn" onClick={() => navigate(`study/${o.id}`)}>📖 Изучать</button>
                <span className="spacer" />
                <button className="btn icon ghost" title="Изменить" aria-label="Изменить" onClick={() => setEditing(o)}>✎</button>
                <button
                  className="btn icon ghost"
                  title="Скачать PGN"
                  aria-label="Скачать PGN"
                  onClick={() => downloadText(safeFileName(o.name) + '.pgn', exportPgn(o), 'application/x-chess-pgn')}
                >
                  ⬇
                </button>
                <button
                  className="btn icon ghost danger"
                  title="Удалить"
                  aria-label="Удалить"
                  onClick={() => confirm(`Удалить дебют «${o.name}» и его прогресс?`) && deleteOpening(o.id)}
                >
                  🗑
                </button>
              </div>
            </div>
          );
        })}
        {!list.length && (
          <div className="card center-card">
            <p className="muted">{q ? 'Ничего не найдено.' : 'Библиотека пуста. Создайте дебют или импортируйте PGN.'}</p>
          </div>
        )}
      </div>
      {editing && <EditModal opening={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} />}
    </div>
  );
}
