import { scrollWithin } from '../lib/scroll';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Opening } from '../lib/tree';
import { turnOf } from '../lib/tree';
import { nodeComment, useLang, useT } from '../i18n';

interface Props {
  opening: Opening;
  current: string;
  onSelect: (id: string) => void;
}

/** Full move tree: main line inline, alternatives as indented variations. */
export default function MoveTree({ opening, current, onSelect }: Props) {
  const t = useT();
  const lang = useLang();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollWithin(ref.current);
  }, [current]);

  const moveBtn = (id: string, forceNum: boolean) => {
    const n = opening.nodes[id];
    const p = opening.nodes[n.parent!];
    const num = p.fen.split(' ')[5];
    const white = turnOf(p.fen) === 'w';
    return (
      <span key={id} className="mv-wrap">
        {white ? <span className="mv-num">{num}.</span> : forceNum ? <span className="mv-num">{num}…</span> : null}
        <button type="button" className={`mv ${current === id ? 'current' : ''}`} onClick={() => onSelect(id)}>
          {n.san}
        </button>
        {n.comment ? <span className="mv-comment">{nodeComment(opening, id, lang)}</span> : null}
      </span>
    );
  };

  // renders line continuing from the children of nodeId
  const renderLine = (nodeId: string, forceFirst: boolean, depth: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let node = opening.nodes[nodeId];
    let force = forceFirst;
    while (node && node.children.length) {
      const [main, ...alts] = node.children;
      out.push(moveBtn(main, force));
      force = !!opening.nodes[main].comment;
      if (alts.length) {
        out.push(
          <div key={'v' + main} className={`variations depth-${Math.min(depth, 4)}`}>
            {alts.map((a) => (
              <div key={a} className="variation">
                {moveBtn(a, true)}
                {renderLine(a, !!opening.nodes[a].comment, depth + 1)}
              </div>
            ))}
          </div>,
        );
        force = true;
      }
      node = opening.nodes[main];
    }
    return out;
  };

  const root = opening.nodes[opening.rootId];
  return (
    <div className="movetree" ref={ref}>
      <button type="button" className={`mv mv-start ${current === opening.rootId ? 'current' : ''}`} onClick={() => onSelect(opening.rootId)}>
        {t.treeStart}
      </button>
      {root.comment ? <span className="mv-comment">{nodeComment(opening, root.id, lang)}</span> : null}
      {root.children.length ? renderLine(opening.rootId, true, 0) : <p className="muted small">{t.treeEmpty}</p>}
    </div>
  );
}
