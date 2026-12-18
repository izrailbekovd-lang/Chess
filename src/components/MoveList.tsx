import { scrollWithin } from '../lib/scroll';
import { useEffect, useRef } from 'react';
import type { Opening } from '../lib/tree';
import { turnOf } from '../lib/tree';
import { useT } from '../i18n';

interface Props {
  opening: Opening;
  path: string[]; // node ids, starting with root
  current?: string;
  onSelect?: (id: string) => void;
  marks?: Record<string, 'ok' | 'hint' | 'fail'>;
}

/** Linear list of moves in numbered pairs. */
export default function MoveList({ opening, path, current, onSelect, marks }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollWithin(ref.current);
  }, [current, path.length]);

  const items: React.ReactNode[] = [];
  for (let i = 1; i < path.length; i++) {
    const node = opening.nodes[path[i]];
    const parent = opening.nodes[path[i - 1]];
    if (!node || !parent) continue;
    const num = parent.fen.split(' ')[5];
    const white = turnOf(parent.fen) === 'w';
    if (white) items.push(<span key={'n' + i} className="mv-num">{num}.</span>);
    else if (i === 1) items.push(<span key={'n' + i} className="mv-num">{num}…</span>);
    const mark = marks?.[node.id];
    items.push(
      <button
        key={node.id}
        type="button"
        className={`mv ${current === node.id ? 'current' : ''} ${mark ? 'mark-' + mark : ''}`}
        onClick={onSelect ? () => onSelect(node.id) : undefined}
        disabled={!onSelect}
      >
        {node.san}
      </button>,
    );
  }
  return (
    <div className="movelist" ref={ref}>
      {items.length ? items : <span className="muted">{t.noMoves}</span>}
    </div>
  );
}
