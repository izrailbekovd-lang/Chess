import { useEffect, useMemo, useState } from 'react';
import { Empty, Loading, Modal, SidePicker } from '../components/ui';
import { ecoRange, familyName, groupBranches, groupTitle, movesText, translateVariation, useLibrary, variationName, type Library, type LibGroup } from '../lib/library';
import { addLibraryLines, findGroupOpening } from '../lib/repertoireActions';
import { navigate } from '../lib/router';
import { markRecentGroup, toggleFavoriteGroup, useStore } from '../lib/store';
import type { Side } from '../lib/tree';
import { useLang, useT } from '../i18n';

/** Default side when adding to the repertoire: the side of the popular collection, else White. The user can change it. */
function defaultSide(g: LibGroup): Side {
  return g.side ?? 'w';
}

export function AddToRepertoireModal({ lib, g, entries, onClose }: { lib: Library; g: LibGroup; entries: number[]; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const [side, setSide] = useState<Side>(defaultSide(g));
  const [name, setName] = useState(groupTitle(g, lang));
  const [done, setDone] = useState<{ id: string; added: number; created: boolean } | null>(null);
  const existing = findGroupOpening(g.id, side);

  const submit = () => {
    const r = addLibraryLines(lib, entries, side, name.trim() || groupTitle(g, lang), g.id);
    setDone({ id: r.openingId, added: r.added, created: r.created });
  };

  return (
    <Modal title={t.addToRepertoire} onClose={onClose}>
      {done ? (
        <div className="form">
          <div className="feedback fb-ok" role="status">{done.added ? t.addedToRepertoire(done.added, done.created) : t.alreadyInRepertoire}</div>
          <div className="row gap end wrap">
            <button className="btn ghost" onClick={onClose}>{t.close}</button>
            <button className="btn" onClick={() => navigate(`study/${done.id}`)}>{t.openInRepertoire}</button>
            <button className="btn primary" onClick={() => navigate(`train/line?src=rep&o=${done.id}`)}>{t.trainBtn}</button>
          </div>
        </div>
      ) : (
        <div className="form">
          <p className="muted small">{t.addLinesInfo(entries.length)}</p>
          <label>
            {t.iPlay}
            <SidePicker value={side} onChange={setSide} />
          </label>
          {existing ? (
            <p className="small">{t.willMergeInto(existing.name)}</p>
          ) : (
            <label>
              {t.nameLabel}
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <div className="row gap end">
            <button className="btn ghost" onClick={onClose}>{t.cancel}</button>
            <button className="btn primary" onClick={submit} data-testid="confirm-add">{t.add}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function LibraryGroupView({ groupId }: { groupId: string }) {
  const lib = useLibrary();
  const t = useT();
  const lang = useLang();
  const fav = useStore((s) => s.library.favorites.includes(groupId));
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState<number[] | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());

  useEffect(() => {
    markRecentGroup(groupId);
  }, [groupId]);

  const g = lib?.groupById.get(groupId);
  const branches = useMemo(() => (lib && g ? groupBranches(lib, g) : []), [lib, g]);

  if (!lib) return <div className="page"><Loading /></div>;
  if (!g) {
    return (
      <div className="page narrow">
        <Empty icon="🔎" title={t.groupNotFound}>
          <button className="btn primary" onClick={() => navigate('library')}>{t.nav.library}</button>
        </Empty>
      </div>
    );
  }

  const title = groupTitle(g, lang);
  const toggle = (i: number) => {
    const s = new Set(selected);
    if (s.has(i)) s.delete(i);
    else s.add(i);
    setSelected(s);
  };
  const toggleOpen = (id: string) => {
    const s = new Set(open);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setOpen(s);
  };

  return (
    <div className="page">
      <button className="btn ghost small back" onClick={() => navigate('library')}>← {t.nav.library}</button>
      <div className="row gap between wrap section-head">
        <div className="minw0">
          <h1 className="row gap">
            <span>{title}</span>
            <button className={`star ${fav ? 'on' : ''}`} onClick={() => toggleFavoriteGroup(g.id)} aria-pressed={fav} aria-label={fav ? t.unfavorite : t.favorite}>
              {fav ? '★' : '☆'}
            </button>
          </h1>
          <p className="muted small">
            {g.families.join(' / ')} · <span className="eco">{ecoRange(g)}</span> · {t.variationsCount(g.entries.length)}
          </p>
        </div>
        <div className="row gap wrap">
          <button className="btn" onClick={() => navigate(`library/study/${g.id}`)}>{t.studyBtn}</button>
          <button className="btn primary" onClick={() => navigate(`train/setup?src=lib&g=${g.id}`)}>{t.trainBtn}</button>
          <button className="btn" onClick={() => setAdding(g.entries)} data-testid="add-group">{t.addAllToRepertoire}</button>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="sticky-bar card row gap between wrap">
          <span>{t.selectedCount(selected.size)}</span>
          <div className="row gap">
            <button className="btn ghost" onClick={() => setSelected(new Set())}>{t.clearSelection}</button>
            <button className="btn primary" onClick={() => setAdding([...selected])} data-testid="add-selected">{t.addSelected}</button>
          </div>
        </div>
      )}

      <p className="muted small">{t.groupHelp}</p>

      <div className="branch-list">
        {branches.map((b) => {
          const isOpen = open.has(b.id) || branches.length <= 3;
          const head = lib.entries[b.entries[0]];
          return (
            <section key={b.id} className="card branch">
              <button className="branch-head" onClick={() => toggleOpen(b.id)} aria-expanded={isOpen}>
                <span className="minw0">
                  <b className="ellipsis" title={b.name || b.family}>{b.name ? translateVariation(b.name, lang) : familyName(b.family, lang)}</b>
                  <small className="muted ellipsis">{b.name && g.families.length > 1 ? `${b.family} · ` : ''}{movesText(head.san)}</small>
                </span>
                <span className="muted small nowrap">{t.variationsCount(b.entries.length)} {isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen && (
                <div className="entry-list">
                  {b.entries.map((i) => {
                    const e = lib.entries[i];
                    return (
                      <div key={i} className="entry-row" data-testid="entry-row">
                        <input type="checkbox" checked={selected.has(i)} onChange={() => toggle(i)} aria-label={t.selectVariation} />
                        <span className="eco">{e.eco}</span>
                        <div className="minw0 grow">
                          <div className="ellipsis" title={e.name}>{e.variation ? variationName(e, lang) : familyName(e.family, lang)}</div>
                          <div className="mono small muted ellipsis">{movesText(e.san)}</div>
                          {e.children.length > 0 && <div className="small muted">{t.continuationsCount(e.children.length)}</div>}
                        </div>
                        <button className="btn small" onClick={() => navigate(`library/study/${g.id}?e=${i}`)}>{t.studyBtnShort}</button>
                        <button className="btn small primary" onClick={() => navigate(`train/setup?src=lib&g=${g.id}&e=${i}`)}>{t.trainBtnShort}</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {adding && <AddToRepertoireModal lib={lib} g={g} entries={adding} onClose={() => { setAdding(null); setSelected(new Set()); }} />}
    </div>
  );
}
