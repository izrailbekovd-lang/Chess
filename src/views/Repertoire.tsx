import { useRef, useState } from 'react';
import { Modal, Progress, SidePicker } from '../components/ui';
import { downloadText, readFileText, safeFileName } from '../lib/files';
import { exportPgn, parsePgn, type PgnError, type PgnWarning } from '../lib/pgn';
import { blackCoverage, openingStats, repIndex } from '../lib/repertoire';
import { navigate } from '../lib/router';
import { addOpenings, deleteOpening, getState, saveOpening, useStore } from '../lib/store';
import { pathText } from '../lib/trainer';
import { createOpening, mergeInto, type Opening, type Side } from '../lib/tree';
import { openingDesc, openingName, pgnErrorText, pgnWarningText, useLang, useT, type Dict } from '../i18n';

type FormError = { k: 'name' } | { k: 'moves'; errors: PgnError[] } | null;
type ImportResult =
  | { k: 'none' }
  | { k: 'done'; openings: number; games: number; errors: { game: number; e: PgnError }[]; warnings: PgnWarning[] }
  | null;

function importResultText(t: Dict, r: NonNullable<ImportResult>): string {
  if (r.k === 'none') return t.importNoGames;
  const list = r.errors.slice(0, 4).map((x) => t.gameN(x.game, pgnErrorText(t, x.e))).join('; ');
  return t.importDone(r.openings, r.games) + (r.errors.length ? t.importSkipped(list + (r.errors.length > 4 ? '…' : '')) : '');
}

/** Sums warnings of several games by type */
function sumWarnings(ws: PgnWarning[]): PgnWarning[] {
  const m = new Map<PgnWarning['type'], number>();
  for (const w of ws) m.set(w.type, (m.get(w.type) ?? 0) + w.count);
  return [...m].map(([type, count]) => ({ type, count }));
}

function EditModal({ opening, onClose }: { opening?: Opening; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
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
          {t.notesLabel}
          <textarea className="input textarea" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t.notesPlaceholder} />
        </label>
        {!opening && (
          <label>
            {t.movesPgnLabel}
            <textarea className="input textarea mono" rows={4} value={pgn} onChange={(e) => setPgn(e.target.value)} placeholder="1. e4 e5 2. Nf3 Nc6 (2... d6 3. d4) 3. d4" />
            <small className="muted">{t.movesPgnHint}</small>
          </label>
        )}
        {error && (
          <div className="feedback fb-error" role="alert">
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

export function ImportModal({ onClose, defaultSide = 'w' }: { onClose: () => void; defaultSide?: Side }) {
  const t = useT();
  const [text, setText] = useState('');
  const [side, setSide] = useState<Side>(defaultSide);
  const [merge, setMerge] = useState(false);
  const [name, setName] = useState('');
  const [result, setResult] = useState<ImportResult>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (f?: File | null) => {
    if (!f) return;
    const content = await readFileText(f);
    setText(content);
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
      const byName = new Map<string, Opening>();
      for (const g of games) {
        const ex = byName.get(g.opening.name);
        if (ex) mergeInto(ex, g.opening);
        else byName.set(g.opening.name, g.opening);
      }
      created.push(...byName.values());
    }
    addOpenings(created);
    setResult({ k: 'done', openings: created.length, games: games.length, errors, warnings: sumWarnings(games.flatMap((g) => g.warnings)) });
  };

  return (
    <Modal title={t.importTitle} onClose={onClose}>
      <div className="form">
        <p className="muted small">{t.importHelp}</p>
        <textarea
          className="input textarea mono"
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`[Event "${t.exampleOpening}"]\n\n1. e4 e5 2. Nf3 Nc6 3. d4 exd4 4. Nxd4 *`}
          data-testid="pgn-text"
        />
        <div className="row gap wrap">
          <input ref={fileRef} type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} data-testid="pgn-file" />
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
          <div className={`feedback ${result.k === 'done' && !result.errors.length ? 'fb-ok' : 'fb-error'}`} role="status" data-testid="import-result">
            {importResultText(t, result)}
            {result.k === 'done' && result.warnings.length > 0 && (
              <div className="small">{t.importUnsupported(result.warnings.map((w) => pgnWarningText(t, w)).join('; '))}</div>
            )}
          </div>
        )}
        <div className="row gap end">
          <button type="button" className="btn ghost" onClick={onClose}>{result ? t.done : t.cancel}</button>
          <button type="button" className="btn primary" onClick={doImport} disabled={!text.trim()} data-testid="do-import">{t.importBtn}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function Repertoire() {
  const openings = useStore((s) => s.openings);
  const cards = useStore((s) => s.cards);
  const t = useT();
  const lang = useLang();
  const [side, setSide] = useState<Side>('w');
  const [editing, setEditing] = useState<Opening | 'new' | null>(null);
  const [importing, setImporting] = useState(false);

  const idx = repIndex(openings);
  const list = Object.values(openings)
    .filter((o) => o.side === side)
    .sort((a, b) => openingName(a, lang).localeCompare(openingName(b, lang), t.locale));
  const counts = { w: Object.values(openings).filter((o) => o.side === 'w').length, b: Object.values(openings).filter((o) => o.side === 'b').length };
  const coverage = side === 'b' ? blackCoverage(openings) : [];
  const favorites = list.flatMap((o) => Object.values(o.nodes).filter((n) => n.favorite).map((n) => ({ o, n })));

  const exportAll = () => {
    const all = Object.values(getState().openings).map(exportPgn).join('\n');
    downloadText('debutatlas-repertoire.pgn', all, 'application/x-chess-pgn');
  };

  return (
    <div className="page">
      <div className="row gap between wrap section-head">
        <h1>{t.repertoireTitle}</h1>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => navigate('library')}>{t.addFromLibrary}</button>
          <button className="btn" onClick={() => setEditing('new')}>{t.newOpening}</button>
          <button className="btn" onClick={() => setImporting(true)} data-testid="import-pgn">{t.importPgn}</button>
          <button className="btn" onClick={exportAll} disabled={!Object.keys(openings).length} data-testid="export-pgn">{t.exportAll}</button>
        </div>
      </div>
      <p className="muted small">{t.repertoireHelp}</p>

      <div className="segmented tabs" role="tablist">
        <button role="tab" aria-selected={side === 'w'} className={side === 'w' ? 'on' : ''} onClick={() => setSide('w')} data-testid="tab-w">♔ {t.white} ({counts.w})</button>
        <button role="tab" aria-selected={side === 'b'} className={side === 'b' ? 'on' : ''} onClick={() => setSide('b')} data-testid="tab-b">♚ {t.black} ({counts.b})</button>
      </div>

      {side === 'b' && (
        <div className="card coverage">
          <h3>{t.coverageTitle}</h3>
          <div className="coverage-grid">
            {coverage.map((c) => (
              <div key={c.uci} className={`cov ${c.answered ? 'ok' : 'missing'}`}>
                <b className="mono">1.{c.san}</b>
                <span className="small">{c.answered ? t.coverageOk : c.present ? t.coverageNoReply : t.coverageMissing}</span>
                {c.answered ? (
                  <button className="btn small" onClick={() => navigate(`study/${c.openingIds[0]}`)}>{t.studyBtnShort}</button>
                ) : (
                  <button className="btn small" onClick={() => navigate(`library?first=${c.uci}`)}>{t.findInLibrary}</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="opening-grid">
        {list.map((o) => {
          const st = openingStats(idx, o, cards);
          const desc = openingDesc(o, lang);
          return (
            <div key={o.id} className="card opening-card" data-testid="opening-card">
              <div className="row gap between">
                <button className="link-title minw0" onClick={() => navigate(`study/${o.id}`)}>
                  <h3 className="ellipsis">{openingName(o, lang)}</h3>
                </button>
              </div>
              {desc && <p className="muted small clamp2">{desc}</p>}
              <div className="meta small muted">
                <span>{t.statLines}: <b>{st.lines}</b></span>
                <span>{t.statPositions}: <b>{st.positions}</b></span>
                <span>{t.statLearned}: <b>{st.learned}</b></span>
                {st.due > 0 && <span className="due">{t.statDue}: <b>{st.due}</b></span>}
              </div>
              <Progress value={st.positions ? st.learned / st.positions : 0} label={t.learnedPct(st.positions ? Math.round((st.learned / st.positions) * 100) : 0)} />
              <div className="row gap wrap">
                <button className="btn primary" onClick={() => navigate(`train/setup?src=rep&o=${o.id}`)}>{t.trainBtn}</button>
                <button className="btn" onClick={() => navigate(`study/${o.id}`)}>{t.treeBtn}</button>
                <span className="spacer" />
                <button className="btn icon ghost" title={t.edit} aria-label={t.edit} onClick={() => setEditing(o)}>✎</button>
                <button className="btn icon ghost" title={t.downloadPgn} aria-label={t.downloadPgn} onClick={() => downloadText(safeFileName(o.name) + '.pgn', exportPgn(o), 'application/x-chess-pgn')}>⬇</button>
                <button className="btn icon ghost danger" title={t.delete} aria-label={t.delete} onClick={() => confirm(t.confirmDeleteOpening(openingName(o, lang))) && deleteOpening(o.id)}>🗑</button>
              </div>
            </div>
          );
        })}
        {!list.length && (
          <div className="card center-card">
            <p className="muted">{t.repertoireEmpty}</p>
            <button className="btn primary" onClick={() => navigate('library')}>{t.addFromLibrary}</button>
          </div>
        )}
      </div>

      {favorites.length > 0 && (
        <>
          <h2 className="section-title">{t.favoritePositions}</h2>
          <div className="entry-list">
            {favorites.map(({ o, n }) => (
              <div key={o.id + n.id} className="entry-row">
                <span aria-hidden="true">★</span>
                <div className="minw0 grow">
                  <div className="ellipsis"><b>{openingName(o, lang)}</b></div>
                  <div className="mono small muted ellipsis">{pathText(o, n.id)}</div>
                </div>
                <button className="btn small" onClick={() => navigate(`study/${o.id}?node=${n.id}`)}>{t.studyBtnShort}</button>
              </div>
            ))}
          </div>
        </>
      )}

      {editing && <EditModal opening={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {importing && <ImportModal defaultSide={side} onClose={() => setImporting(false)} />}
    </div>
  );
}
