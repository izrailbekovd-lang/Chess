import { Chess, type Square } from 'chess.js';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chessboard, type Arrow } from 'react-chessboard';
import { useStore, type BoardTheme } from '../lib/store';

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
  /** Which side can move pieces; 'both' for free analysis, 'none' to lock */
  movable: 'w' | 'b' | 'both' | 'none';
  lastMove?: [string, string] | null;
  arrows?: Arrow[];
  hintSquares?: string[];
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

export default function Board({ fen, orientation, onMove, movable, lastMove, arrows, hintSquares, errorSquare, id }: Props) {
  const settings = useStore((s) => s.settings);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => setSelected(null), [fen]);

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
    const isPromo = piece.type === 'p' && (to[1] === '8' || to[1] === '1');
    const legal = chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to);
    if (!legal) return false;
    const ok = onMove({ from, to, promotion: isPromo ? 'q' : undefined });
    setSelected(null);
    return ok;
  };

  const onSquareClick = ({ square }: { square: string }) => {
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
    }
    if (piece && canMoveColor(piece.color)) setSelected(square);
    else setSelected(null);
  };

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    for (const sq of lastMove) squareStyles[sq] = { background: 'rgba(255, 214, 51, 0.42)' };
  }
  for (const sq of hintSquares ?? []) {
    squareStyles[sq] = { ...squareStyles[sq], boxShadow: 'inset 0 0 0 4px rgba(56, 152, 255, 0.95)', background: 'rgba(56,152,255,0.3)' };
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

  return (
    <div className="board" data-testid="board">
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
          boardStyle: { borderRadius: '6px', overflow: 'hidden' },
          dropSquareStyle: { boxShadow: 'inset 0 0 0 4px rgba(255,255,255,0.55)' },
          allowDragOffBoard: false,
          dragActivationDistance: 4,
          canDragPiece: ({ piece }) => canMoveColor(piece.pieceType[0]),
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
    </div>
  );
}
