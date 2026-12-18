import { useMemo, useState } from 'react';
import { Empty, Loading, SideBadge, SidePicker } from '../components/ui';
import { navigate } from '../lib/router';
import { variationOptions, type OpponentMode } from '../lib/trainer';
import type { Side } from '../lib/tree';
import { useLang, useT } from '../i18n';
import { translateLibraryLabel } from '../lib/library/variationNames';
import { useTrainTree } from './trainScope';

/** Choose variation (or group), colour and opponent behaviour, then start. */
export default function TrainSetup({ query }: { query: URLSearchParams }) {
  const t = useT();
  const lang = useLang();
  const tt = useTrainTree(query);
  const randomMode = query.get('mode') === 'random';
  const [side, setSide] = useState<Side | null>(null);
  const [opp, setOpp] = useState<OpponentMode>(randomMode || tt.source === 'lib' ? 'random' : 'weak');
  const [focus, setFocus] = useState<string | null>(null);

  const options = useMemo(() => (tt.tree ? variationOptions(tt.tree) : []), [tt.tree?.id, tt.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (tt.status === 'loading') return <div className="page"><Loading /></div>;
  if (tt.status === 'missing' || !tt.tree) {
    return (
      <div className="page narrow">
        <Empty icon="🔎" title={t.openingNotFound} text={t.openingNotFoundText}>
          <button className="btn primary" onClick={() => navigate('train')}>{t.chooseOpening}</button>
        </Empty>
      </div>
    );
  }

  const tree = tt.tree;
  // a chosen library entry preselects the variation that ends with it
  const entry = query.get('e');
  const entryNode = entry !== null ? Object.values(tree.nodes).find((n) => n.entries?.includes(Number(entry)))?.id : undefined;
  const chosen = focus ?? entryNode ?? '';
  const chosenSide = side ?? tt.side;
  const labelOf = (id: string) => {
    const n = tree.nodes[id];
    return n?.comment && tree.library ? translateLibraryLabel(n.comment.split(' / ')[0], lang) : '';
  };

  const start = () => {
    const p = new URLSearchParams();
    p.set('src', tt.source);
    if (tt.source === 'rep') p.set('o', tt.refId!);
    else {
      p.set('g', tt.refId!);
      const b = query.get('b');
      if (b) p.set('b', b);
      p.set('side', chosenSide);
    }
    if (chosen) p.set('node', chosen);
    p.set('opp', opp);
    if (randomMode) p.set('mode', 'random');
    navigate(`train/line?${p.toString()}`);
  };

  return (
    <div className="page narrow">
      <button className="btn ghost small back" onClick={() => history.back()}>← {t.back}</button>
      <div className="card form setup" data-testid="train-setup">
        <div className="eyebrow">{randomMode ? t.modeTitles.random : t.setupTitle}</div>
        <h1>{tt.title}</h1>
        <p className="muted small">{tt.source === 'rep' ? t.setupRepNote : t.setupLibNote}</p>

        <label>
          {t.variationLabel}
          <select className="input" value={chosen} onChange={(e) => setFocus(e.target.value)} data-testid="variation-select">
            <option value="">{t.allVariations}</option>
            {entryNode && !options.some((o) => o.id === entryNode) && <option value={entryNode}>{labelOf(entryNode)}</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {'\u00a0\u00a0'.repeat(o.depth)}
                {o.label}
                {labelOf(o.id) ? ` — ${labelOf(o.id)}` : ''} ({t.linesShort(o.lines)})
              </option>
            ))}
          </select>
        </label>

        <label>
          {t.colorLabel}
          {tt.source === 'rep' ? (
            <div className="row gap">
              <SideBadge side={tt.side} />
              <span className="muted small">{t.colorFixedNote}</span>
            </div>
          ) : (
            <SidePicker value={chosenSide} onChange={setSide} />
          )}
        </label>

        <fieldset className="radio-group">
          <legend>{t.opponentLabel}</legend>
          <label className="check">
            <input type="radio" name="opp" checked={opp === 'random'} onChange={() => setOpp('random')} />
            <span>
              <b>{t.oppRandom}</b>
              <small className="muted">{t.oppRandomNote}</small>
            </span>
          </label>
          {tt.source === 'rep' && (
            <label className="check">
              <input type="radio" name="opp" checked={opp === 'weak'} onChange={() => setOpp('weak')} />
              <span>
                <b>{t.oppWeak}</b>
                <small className="muted">{t.oppWeakNote}</small>
              </span>
            </label>
          )}
        </fieldset>

        <button className="btn primary big" onClick={start} data-testid="start-training">{t.startBtn}</button>
      </div>
    </div>
  );
}
