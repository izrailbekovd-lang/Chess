let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export type SoundKind = 'move' | 'capture' | 'error' | 'success';

export function playSound(kind: SoundKind, enabled: boolean) {
  if (!enabled) return;
  switch (kind) {
    case 'move':
      tone(420, 0.07, 'triangle', 0.25);
      break;
    case 'capture':
      tone(300, 0.09, 'square', 0.12);
      tone(520, 0.06, 'triangle', 0.15, 0.03);
      break;
    case 'error':
      tone(180, 0.18, 'sawtooth', 0.08);
      break;
    case 'success':
      tone(523, 0.12, 'sine', 0.2);
      tone(659, 0.12, 'sine', 0.2, 0.1);
      tone(784, 0.2, 'sine', 0.2, 0.2);
      break;
  }
}
