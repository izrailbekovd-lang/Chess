import { useEffect, type ReactNode } from 'react';
import type { Side } from '../lib/tree';
import { useT } from '../i18n';

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" className="logo">
      <defs>
        <clipPath id="logo-r">
          <rect width="512" height="512" rx="112" />
        </clipPath>
      </defs>
      <g clipPath="url(#logo-r)">
        <rect width="512" height="512" fill="#1f6b4c" />
        <g fill="#fff" opacity=".1">
          {[0, 1, 2, 3].flatMap((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={(c * 2 + (r % 2)) * 128} y={r * 128} width="128" height="128" />))}
        </g>
      </g>
      <g transform="translate(46 40) scale(9.6)" fill="none" fillRule="evenodd" stroke="#14251c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" fill="#f6f1e4" />
        <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" fill="#f6f1e4" />
        <path d="M 9.5 25.5 A 0.5 0.5 0 1 1 8.5,25.5 A 0.5 0.5 0 1 1 9.5 25.5 z" fill="#14251c" />
      </g>
    </svg>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between modal-head">
          <h2>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label={t.close}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SidePicker({ value, onChange }: { value: Side; onChange: (s: Side) => void }) {
  const t = useT();
  return (
    <div className="segmented" role="group" aria-label={t.side}>
      <button type="button" className={value === 'w' ? 'on' : ''} aria-pressed={value === 'w'} onClick={() => onChange('w')} data-testid="side-w">♔ {t.white}</button>
      <button type="button" className={value === 'b' ? 'on' : ''} aria-pressed={value === 'b'} onClick={() => onChange('b')} data-testid="side-b">♚ {t.black}</button>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function SideBadge({ side }: { side: Side }) {
  const t = useT();
  return <span className={`badge side-${side}`}>{side === 'w' ? t.forWhite : t.forBlack}</span>;
}

export function Empty({ icon, title, text, children }: { icon?: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="card center-card">
      {icon && <div className="big-emoji" aria-hidden="true">{icon}</div>}
      <h2>{title}</h2>
      {text && <p className="muted">{text}</p>}
      {children && <div className="row gap center wrap">{children}</div>}
    </div>
  );
}

export function Loading() {
  const t = useT();
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" /> {t.loading}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="progress" title={label} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
