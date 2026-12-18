import { useMemo, useState } from 'react';
import { Loading } from '../components/ui';
import {
  ecoRange,
  familyName,
  groupTitle,
  variationName,
  matchesFirstMove,
  movesText,
  searchLibrary,
  useLibrary,
  type FirstMoveFilter,
  type LibGroup,
  type Library as Lib,
} from '../lib/library';
import { navigate } from '../lib/router';
import { toggleFavoriteGroup, useStore } from '../lib/store';
import { useLang, useT } from '../i18n';

type Filter = 'all' | FirstMoveFilter | 'fav' | 'studying' | 'recent';

const FILTERS: { id: Filter; label?: string }[] = [
  { id: 'all' },
  { id: 'e2e4', label: '1.e4' },
  { id: 'd2d4', label: '1.d4' },
  { id: 'c2c4', label: '1.c4' },
  { id: 'g1f3', label: '1.Nf3' },
  { id: 'other' },
  { id: 'fav' },
  { id: 'studying' },
  { id: 'recent' },
];

const PAGE = 30;

export function useStudying(): Set<string> {
  const openings = useStore((s) => s.openings);
  const history = useStore((s) => s.history);
  return useMemo(() => {
    const s = new Set<string>();
    for (const o of Object.values(openings)) if (o.libraryGroup) s.add(o.libraryGroup);
    for (const h of history) if (h.source === 'lib' && h.openingId) s.add(h.openingId);
    return s;
  }, [openings, history]);
}

export function GroupCard({ lib, g, matches }: { lib: Lib; g: LibGroup; matches?: number }) {
  const t = useT();
  const lang = useLang();
  const fav = useStore((s) => s.library.favorites.includes(g.id));
  const title = groupTitle(g, lang);
  const original = g.families.join(' / ');
  return (
    <div className="card opening-card" data-testid="group-card">
      <div className="row gap between">
        <button className="link-title minw0" onClick={() => navigate(`library/g/${g.id}`)}>
          <h3 className="ellipsis">{title}</h3>
        </button>
        <button className={`star ${fav ? 'on' : ''}`} onClick={() => toggleFavoriteGroup(g.id)} aria-pressed={fav} aria-label={fav ? t.unfavorite : t.favorite} title={fav ? t.unfavorite : t.favorite}>
          {fav ? '★' : '☆'}
        </button>
      </div>
      {title !== original && <div className="muted small ellipsis">{original}</div>}
      <div className="meta small muted">
        <span className="eco">{ecoRange(g)}</span>
        <span>{t.variationsCount(g.entries.length)}</span>
        {matches !== undefined && <span className="due">{t.matchesCount(matches)}</span>}
        <span className="mono">{movesText(lib.entries[g.entries[0]].san.slice(0, 2))}</span>
      </div>
      <div className="row gap wrap">
        <button className="btn" onClick={() => navigate(`library/study/${g.id}`)}>{t.studyBtn}</button>
        <button className="btn primary" onClick={() => navigate(`train/setup?src=lib&g=${g.id}`)}>{t.trainBtn}</button>
      </div>
    </div>
  );
}

export default function Library({ initialFilter }: { initialFilter?: string | null }) {
  const lib = useLibrary();
  const t = useT();
  const lang = useLang();
  const favorites = useStore((s) => s.library.favorites);
  const recent = useStore((s) => s.library.recent);
  const studying = useStudying();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.id === initialFilter) ? (initialFilter as Filter) : 'all');
  const [limit, setLimit] = useState(PAGE);
  const [entryLimit, setEntryLimit] = useState(20);

  const result = useMemo(() => (lib && q.trim() ? searchLibrary(lib, q) : null), [lib, q]);

  if (!lib) return <div className="page"><h1>{t.libraryTitle}</h1><Loading /></div>;

  const families = new Set(lib.entries.map((e) => e.family)).size;
  const ecos = new Set(lib.entries.map((e) => e.eco)).size;

  const pass = (g: LibGroup) => {
    if (result && !result.groups.has(g.id)) return false;
    switch (filter) {
      case 'all':
        return true;
      case 'fav':
        return favorites.includes(g.id);
      case 'studying':
        return studying.has(g.id);
      case 'recent':
        return recent.includes(g.id);
      default:
        return matchesFirstMove(g, filter);
    }
  };
  // alphabetical by the name shown in the current language (quotes ignored)
  const sortKey = (g: LibGroup) => groupTitle(g, lang).replace(/[«»]/g, '');
  const collator = new Intl.Collator(lang);
  let groups = lib.groups.filter(pass).sort((a, b) => collator.compare(sortKey(a), sortKey(b)));
  if (filter === 'recent') groups = recent.map((id) => lib.groupById.get(id)).filter((g): g is LibGroup => !!g && pass(g));
  if (filter === 'fav') groups = favorites.map((id) => lib.groupById.get(id)).filter((g): g is LibGroup => !!g && pass(g));
  if (result) groups.sort((a, b) => (result.groups.get(b.id) ?? 0) - (result.groups.get(a.id) ?? 0));
  const showPopular = !result && filter === 'all';
  const rest = showPopular ? groups.filter((g) => !g.popular) : groups;

  const setF = (f: Filter) => {
    setFilter(f);
    setLimit(PAGE);
  };

  return (
    <div className="page">
      <div className="section-head">
        <h1>{t.libraryTitle}</h1>
        <p className="muted small" data-testid="library-counts">
          {t.libraryCounts(lib.entries.length, families, ecos)} · {t.librarySource}
        </p>
      </div>
      <input
        className="input search wide"
        type="search"
        placeholder={t.librarySearch}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setLimit(PAGE);
          setEntryLimit(20);
        }}
        aria-label={t.librarySearch}
        data-testid="library-search"
      />
      <div className="chips" role="group" aria-label={t.filters}>
        {FILTERS.map((f) => (
          <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} aria-pressed={filter === f.id} onClick={() => setF(f.id)}>
            {f.label ?? t.filterNames[f.id as 'all' | 'other' | 'fav' | 'studying' | 'recent']}
          </button>
        ))}
      </div>

      {result && (
        <p className="muted small" role="status">
          {t.searchSummary(result.entries.length, result.groups.size)}
        </p>
      )}

      {showPopular && (
        <>
          <h2 className="section-title">{t.popularWhite}</h2>
          <div className="opening-grid">
            {lib.groups.filter((g) => g.popular && g.side === 'w').map((g) => <GroupCard key={g.id} lib={lib} g={g} />)}
          </div>
          <h2 className="section-title">{t.popularBlack}</h2>
          <div className="opening-grid">
            {lib.groups.filter((g) => g.popular && g.side === 'b').map((g) => <GroupCard key={g.id} lib={lib} g={g} />)}
          </div>
          <h2 className="section-title">{t.allOpenings}</h2>
        </>
      )}

      <div className="opening-grid">
        {rest.slice(0, limit).map((g) => (
          <GroupCard key={g.id} lib={lib} g={g} matches={result?.groups.get(g.id)} />
        ))}
      </div>
      {!rest.length && <p className="muted">{filter === 'fav' ? t.noFavorites : filter === 'studying' ? t.noStudying : filter === 'recent' ? t.noRecent : t.nothingFound}</p>}
      {rest.length > limit && (
        <div className="row center">
          <button className="btn" onClick={() => setLimit(limit + PAGE * 2)}>{t.showMore(rest.length - limit)}</button>
        </div>
      )}

      {result && result.entries.length > 0 && (
        <>
          <h2 className="section-title">{t.matchingVariations}</h2>
          <div className="entry-list">
            {result.entries.slice(0, entryLimit).map((i) => {
              const e = lib.entries[i];
              const g = lib.groupOfFamily.get(e.family)!;
              return (
                <div key={i} className="entry-row" data-testid="entry-row">
                  <span className="eco">{e.eco}</span>
                  <div className="minw0 grow">
                    <div className="ellipsis" title={e.name}><b>{familyName(e.family, lang)}</b>{e.variation ? `: ${variationName(e, lang)}` : ''}</div>
                    <div className="mono small muted ellipsis">{movesText(e.san)}</div>
                  </div>
                  <button className="btn small" onClick={() => navigate(`library/study/${g.id}?e=${i}`)}>{t.studyBtnShort}</button>
                  <button className="btn small primary" onClick={() => navigate(`train/setup?src=lib&g=${g.id}&e=${i}`)}>{t.trainBtnShort}</button>
                </div>
              );
            })}
          </div>
          {result.entries.length > entryLimit && (
            <div className="row center">
              <button className="btn" onClick={() => setEntryLimit(entryLimit + 40)}>{t.showMore(result.entries.length - entryLimit)}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
