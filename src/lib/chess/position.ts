import { Chess } from 'chess.js';

/**
 * Identity of a position for transpositions: piece placement, side to move,
 * castling rights and the en-passant square — the latter only when an
 * en-passant capture is actually legal (otherwise two equal positions could
 * differ just by a meaningless ep square in the FEN). Move counters are ignored.
 */
export function positionKey(fen: string): string {
  const [placement, turn, castling, ep] = fen.split(' ');
  let epPart = '-';
  if (ep && ep !== '-') {
    try {
      const c = new Chess(fen);
      if (c.moves({ verbose: true }).some((m) => m.flags.includes('e'))) epPart = ep;
    } catch {
      epPart = ep;
    }
  }
  return `${placement} ${turn} ${castling || '-'} ${epPart}`;
}
