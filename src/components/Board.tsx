import { Chess, type Square } from 'chess.js';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, defaultPieces, type Arrow } from 'react-chessboard';
import { useStore, type BoardTheme } from '../lib/store';
import { useT } from '../i18n';

export interface BoardMove {
  from: string;
  to: string;
  promotion?: string;
}

interface Props {
  fen: string;
  orientation: 'white' | 'black';
  /** Return true if the move was accepted. */
  onMove?: (m: BoardMove) => boolean;
  /** Called when the user tries a move that is against the rules. */
  onIllegal?: (from: string, to: string) => void;
  /** Which side can move pieces; 'both' for free analysis, 'none' to lock */
  movable: 'w' | 'b' | 'both' | 'none';
  lastMove?: [string, string] | null;
  arrows?: Arrow[];
  /** squares highlighted by a hint (pieces) */
  hintSquares?: string[];
  /** target squares highlighted by a hint */
  targetSquares?: string[];
  errorSquare?: string | null;
  id?: string;
}

const THEMES: Record<BoardTheme, { light: string; dark: string }> = {
  brown: { light: '#f0d9b5', dark: '#b58863' },
  green: { light: '#ebecd0', dark: '#779556' },
  blue: { light: '#dee3e6', dark: '#8ca2ad' },
  gray: { light: '#e0e0e0', dark: '#9e9e9e' },
};

export const BOARD_THEMES = THEMES;

const PROMO = ['q', 'r', 'b', 'n'] as const;

export default function Board({ fen, orientation, onMove, onIllegal, movable, lastMove, arrows, hintSquares, targetSquares, errorSquare, id }: Props) {
  const settings = useStore((s) => s.settings);
  const t = useT();
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => {
    setSelected(null);
    setPromo(null);
  }, [fen]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turn = chess.turn();
  const canMoveColor = (color: string) =>
    movable === 'both' ? color === turn : movable !== 'none' && color === movable && color === turn;

  const dests = useMemo(() => {
    if (!selected) return [] as { to: string; capture: boolean }[];
    return chess
      .moves({ square: selected as Square, verbose: true })
      .map((m) => ({ to: m.to, capture: !!m.captured }));
  }, [chess, selected]);

  const tryMove = (from: string, to: string): boolean => {
    if (!onMove || from === to) return false;
    const piece = chess.get(from as Square);
    if (!piece || !canMoveColor(piece.color)) return false;
    const legal = chess.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to);
    if (!legal.length) {
      onIllegal?.(from, to);
      setSelected(null);
      return false;
    }
    if (legal.some((m) => m.promotion)) {
      // let the user choose the piece
      setPromo({ from, to });
      setSelected(null);
      return false;
    }
    const ok = onMove({ from, to });
    setSelected(null);
    return ok;
  };

  const choosePromotion = (p: string) => {
    if (!promo || !onMove) return;
    onMove({ ...promo, promotion: p });
    setPromo(null);
  };

  const onSquareClick = ({ square }: { square: string }) => {
    if (promo) return;
    const piece = chess.get(square as Square);
    if (selected) {
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (dests.some((d) => d.to === square)) {
        tryMove(selected, square);
        return;
      }
      if (!piece || !canMoveColor(piece.color)) {
        // a target that the selected piece cannot reach
        onIllegal?.(selected, square);
        setSelected(null);
        return;
      }
    }
    if (piece && canMoveColor(piece.color)) setSelected(square);
    else setSelected(null);
  };

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    for (const sq of lastMove) squareStyles[sq] = { background: 'rgba(255, 214, 51, 0.42)' };
  }
  if (chess.inCheck()) {
    const board = chess.board();
    for (const row of board) {
      for (const p of row) {
        if (p && p.type === 'k' && p.color === turn) {
          squareStyles[p.square] = {
            ...squareStyles[p.square],
            background: 'radial-gradient(circle, rgba(255,40,40,0.95) 0%, rgba(230,30,30,0.6) 45%, rgba(200,0,0,0) 75%)',
          };
        }
      }
    }
  }
  for (const sq of hintSquares ?? []) {
    squareStyles[sq] = { ...squareStyles[sq], boxShadow: 'inset 0 0 0 4px rgba(56, 152, 255, 0.95)', background: 'rgba(56,152,255,0.3)' };
  }
  for (const sq of targetSquares ?? []) {
    squareStyles[sq] = { ...squareStyles[sq], boxShadow: 'inset 0 0 0 4px rgba(40, 170, 90, 0.95)', background: 'rgba(40,170,90,0.28)' };
  }
  if (errorSquare) {
    squareStyles[errorSquare] = { ...squareStyles[errorSquare], background: 'rgba(230, 60, 60, 0.55)' };
  }
  if (selected) {
    squareStyles[selected] = { ...squareStyles[selected], background: 'rgba(20, 150, 90, 0.5)' };
    if (settings.showDests) {
      for (const d of dests) {
        squareStyles[d.to] = {
          ...squareStyles[d.to],
          backgroundImage: d.capture
            ? 'radial-gradient(circle, transparent 58%, rgba(20,100,60,0.45) 60%)'
            : 'radial-gradient(circle, rgba(20,100,60,0.45) 18%, transparent 20%)',
          cursor: 'pointer',
        };
      }
    }
  }

  const theme = THEMES[settings.boardTheme] ?? THEMES.brown;
  const color = turn;

  return (
    <div className="board" data-testid="board" data-fen={fen} data-check={chess.inCheck() ? 'true' : undefined}>
      <Chessboard
        options={{
          id: id ?? 'board',
          position: fen,
          boardOrientation: orientation,
          showNotation: settings.showCoords,
          showAnimations: settings.animations,
          animationDurationInMs: 220,
          allowDrawingArrows: true,
          arrows: arrows ?? [],
          clearArrowsOnPositionChange: true,
          squareStyles,
          lightSquareStyle: { backgroundColor: theme.light },
          darkSquareStyle: { backgroundColor: theme.dark },
          darkSquareNotationStyle: { color: theme.light, fontWeight: 600 },
          lightSquareNotationStyle: { color: theme.dark, fontWeight: 600 },
          boardStyle: { borderRadius: '8px', overflow: 'hidden' },
          dropSquareStyle: { boxShadow: 'inset 0 0 0 4px rgba(255,255,255,0.55)' },
          allowDragOffBoard: false,
          dragActivationDistance: 4,
          canDragPiece: ({ piece }) => !promo && canMoveColor(piece.pieceType[0]),
          onPieceDrag: ({ square }) => {
            if (square) setSelected(square);
          },
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            if (!targetSquare) return false;
            return tryMove(sourceSquare, targetSquare);
          },
          onSquareClick,
        }}
      />
      {promo && (
        <div className="promo-overlay" role="dialog" aria-label={t.promoteTo}>
          <div className="promo-box">
            <div className="small muted">{t.promoteTo}</div>
            <div className="promo-row">
              {PROMO.map((p) => {
                const Piece = defaultPieces[`${color}${p.toUpperCase()}`];
                return (
                  <button key={p} className="promo-btn" onClick={() => choosePromotion(p)} aria-label={t.pieceNames[p]} title={t.pieceNames[p]} data-testid={`promo-${p}`}>
                    {Piece ? <Piece /> : p.toUpperCase()}
                  </button>
                );
              })}
            </div>
            <button className="btn ghost small" onClick={() => setPromo(null)}>{t.cancel}</button>
          </div>
        </div>
      )}
    </div>
  );
}
