import { useRef, useState, type ReactNode } from 'react';
import { downloadText, readFileText, safeFileName } from '../lib/files';
import { exportPgn, parsePgn } from '../lib/pgn';
import { navigate } from '../lib/router';
import { deleteOpening, getState, saveOpening, setState, useStore } from '../lib/store';
import { openingStats } from '../lib/training';
import { createOpening, mergeInto, type Opening, type Side } from '../lib/tree';
import { matchesQuery, openingDesc, openingName, pgnErrorText, useLang, useT, type Dict } from '../i18n';
import type { PgnError } from '../lib/pgn';

/** Messages are kept as data so they follow a language switch immediately. */
type FormError = { k: 'name' } | { k: 'moves'; errors: PgnError[] } | null;
type ImportResult =
  | { k: 'none' }
  | { k: 'done'; openings: number; games: number; errors: { game: number; e: PgnError }[] }
  | null;

function importResultText(t: Dict, r: NonNullable<ImportResult>): string {
  if (r.k === 'none') return t.importNoGames;
  const list = r.errors.slice(0, 4).map((x) => t.gameN(x.game, pgnErrorText(t, x.e))).join('; ');
  return t.importDone(r.openings, r.games) + (r.errors.length ? t.importSkipped(list + (r.errors.length > 4 ? '…' : '')) : '');
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between">
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label={t.close}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function SidePicker({ value, onChange }: { value: Side; onChange: (s: Side) => void }) {
  const t = useT();
  return (
    <div className="segmented" role="group" aria-label={t.side}>
      <button type="button" className={value === 'w' ? 'on' : ''} onClick={() => onChange('w')}>♔ {t.forWhite}</button>
      <button type="button" className={value === 'b' ? 'on' : ''} onClick={() => onChange('b')}>♚ {t.forBlack}</button>
    </div>
  );
}

function EditModal({ opening, onClose }: { opening?: Opening; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  // built-in openings are shown translated; unchanged text keeps the original (so other languages still translate it)
  const shownName = opening ? openingName(opening, lang) : '';
  const shownDesc = opening ? openingDesc(opening, lang) ?? '' : '';
  const [name, setName] = useState(shownName);
  const [side, setSide] = useState<Side>(opening?.side ?? 'w');
  const [desc, setDesc] = useState(shownDesc);
  const [pgn, setPgn] = useState('');
  const [error, setError] = useState<FormError>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError({ k: 'name' });
    if (opening) {
      saveOpening({
        ...opening,
        name: name.trim() === shownName ? opening.name : name.trim(),
        side,
        description: desc.trim() === shownDesc.trim() ? opening.description : desc.trim() || undefined,
      });
      onClose();
      return;
    }
    let o = createOpening(name.trim(), side);
    if (pgn.trim()) {
      const games = parsePgn(pgn, side, t.importedName);
      const errs = games.flatMap((g) => g.errors);
      if (errs.length) return setError({ k: 'moves', errors: errs });
      for (const g of games) mergeInto(o, g.opening);
      if (games[0]) o.nodes[o.rootId].comment = games[0].opening.nodes[games[0].opening.rootId].comment;
    }
    o = { ...o, description: desc.trim() || undefined };
    saveOpening(o);
    onClose();
    navigate(`study/${o.id}`);
  };

  return (
    <Modal title={opening ? t.editOpeningTitle : t.newOpeningTitle} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          {t.nameLabel}
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePlaceholder} autoFocus />
        </label>
        <label>
          {t.iPlay}
          <SidePicker value={side} onChange={setSide} />
        </label>
        <label>
          {t.descriptionLabel}
          <textarea className="input textarea" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.optional} />
        </label>
        {!opening && (
          <label>
            {t.movesPgnLabel}
            <textarea
              className="input textarea mono"
              rows={4}
              value={pgn}
              onChange={(e) => setPgn(e.target.value)}
              placeholder="1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. d4"
            />
            <small className="muted">{t.movesPgnHint}</small>
          </label>
        )}
        {error && (
          <div className="feedback fb-error">
            {error.k === 'name' ? t.enterName : t.movesError(error.errors.slice(0, 3).map((e) => pgnErrorText(t, e)).join('; '))}
          </div>
        )}
        <div className="row gap end">
          <button type="button" className="btn ghost" onClick={onClose}>{t.cancel}</button>
          <button type="submit" className="btn primary">{opening ? t.save : t.create}</button>
        </div>
      </form>
    </Modal>
  );
}

function ImportModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [side, setSide] = useState<Side>('w');
  const [merge, setMerge] = useState(false);
  const [name, setName] = useState('');
  const [result, setResult] = useState<ImportResult>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (f?: File | null) => {
    if (!f) return;
    const t = await readFileText(f);
    setText(t);
    if (!name) setName(f.name.replace(/\.pgn$/i, ''));
  };

  const doImport = () => {
    const games = parsePgn(text, side, t.importedName).filter((g) => Object.keys(g.opening.nodes).length > 1);
    if (!games.length) {
      setResult({ k: 'none' });
      return;
    }
    const errors = games.flatMap((g, i) => g.errors.map((e) => ({ game: i + 1, e })));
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
    setResult({ k: 'done', openings: created.length, games: games.length, errors });
  };

  return (
    <Modal title={t.importTitle} onClose={onClose}>
      <div className="form">
        <p className="muted small">
          {t.importHelp}
        </p>
        <textarea
          className="input textarea mono"
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`[Event "${t.exampleOpening}"]\n\n1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 *`}
        />
        <div className="row gap wrap">
          <input ref={fileRef} type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>{t.chooseFile}</button>
        </div>
        <label>
          {t.trainSideLabel}
          <SidePicker value={side} onChange={setSide} />
        </label>
        <label className="check">
          <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
          {t.mergeAll}
        </label>
        {merge && (
          <label>
            {t.openingNameLabel}
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.repertoirePlaceholder} />
          </label>
        )}
        {result && (
          <div className={`feedback ${result.k === 'done' && !result.errors.length ? 'fb-ok' : 'fb-error'}`}>{importResultText(t, result)}</div>
        )}
        <div className="row gap end">
          <button type="button" className="btn ghost" onClick={onClose}>{result ? t.done : t.cancel}</button>
          <button type="button" className="btn primary" onClick={doImport} disabled={!text.trim()}>{t.importBtn}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function Library() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Opening | 'new' | null>(null);
  const [importing, setImporting] = useState(false);

  const list = Object.values(openings)
    .filter((o) => matchesQuery(o, q, lang))
    .sort((a, b) => openingName(a, lang).localeCompare(openingName(b, lang), t.locale));

  const exportAll = () => {
    const all = Object.values(getState().openings).map(exportPgn).join('\n');
    downloadText('debuty.pgn', all, 'application/x-chess-pgn');
  };

  return (
    <div className="page">
      <div className="row gap between wrap section-head">
        <h1>{t.libraryTitle}</h1>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => setEditing('new')}>{t.newOpening}</button>
          <button className="btn" onClick={() => setImporting(true)}>{t.importPgn}</button>
          <button className="btn" onClick={exportAll} disabled={!list.length}>{t.exportAll}</button>
        </div>
      </div>
      <input className="input search wide" placeholder={t.librarySearch} value={q} onChange={(e) => setQ(e.target.value)} />

      <div className="opening-grid">
        {list.map((o) => {
          const st = openingStats(o, cards);
          const pct = st.positions ? Math.round((st.learned / st.positions) * 100) : 0;
          return (
            <div key={o.id} className="card opening-card" data-testid="opening-card">
              <div className="row gap between">
                <div className="row gap minw0">
                  <span className={`side-dot ${o.side}`} title={o.side === 'w' ? t.forWhite : t.forBlack} />
                  <h3 className="ellipsis">{openingName(o, lang)}</h3>
                </div>
                <span className={`badge side-${o.side}`}>{o.side === 'w' ? t.white : t.black}</span>
              </div>
              {o.description && <p className="muted small clamp2">{openingDesc(o, lang)}</p>}
              <div className="meta small muted">
                <span>{t.statLines}: <b>{st.lines}</b></span>
                <span>{t.statLearned}: <b>{st.linesLearned}</b></span>
                <span>{t.statPositions}: <b>{st.positions}</b></span>
                {st.due > 0 && <span className="due">{t.statDue}: <b>{st.due}</b></span>}
              </div>
              <div className="progress" title={t.learnedPct(pct)}>
                <div style={{ width: `${pct}%` }} />
              </div>
              <div className="row gap wrap">
                <button className="btn primary" onClick={() => navigate(`train/o/${o.id}?side=${o.side}`)}>{t.trainBtn}</button>
                <button className="btn" onClick={() => navigate(`study/${o.id}`)}>{t.studyBtn}</button>
                <span className="spacer" />
                <button className="btn icon ghost" title={t.edit} aria-label={t.edit} onClick={() => setEditing(o)}>✎</button>
                <button
                  className="btn icon ghost"
                  title={t.downloadPgn}
                  aria-label={t.downloadPgn}
                  onClick={() => downloadText(safeFileName(o.name) + '.pgn', exportPgn(o), 'application/x-chess-pgn')}
                >
                  ⬇
                </button>
                <button
                  className="btn icon ghost danger"
                  title={t.delete}
                  aria-label={t.delete}
                  onClick={() => confirm(t.confirmDeleteOpening(openingName(o, lang))) && deleteOpening(o.id)}
                >
                  🗑
                </button>
              </div>
            </div>
          );
        })}
        {!list.length && (
          <div className="card center-card">
            <p className="muted">{q ? t.nothingFound : t.libraryEmpty}</p>
          </div>
        )}
      </div>
      {editing && <EditModal opening={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {importing && <ImportModal onClose={() => setImporting(false)} />}
    </div>
  );
}
