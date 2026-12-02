let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

/** Subtle Fortnite-inspired tactical synth feedback (soft attack, lowpass velvet tone) */
export function playUiSound(kind: 'equip' | 'style' | 'combo' | 'tab', enabled = true): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1900, now);
  filter.connect(ctx.destination);

  const note = (freq: number, startOffset: number, dur: number, vol: number, type: OscillatorType = 'triangle') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.linearRampToValueAtTime(vol, now + startOffset + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.02);
  };

  if (kind === 'equip') {
    note(523.25, 0, 0.14, 0.055, 'triangle');
    note(783.99, 0.045, 0.19, 0.065, 'sine');
  } else if (kind === 'style') {
    note(659.25, 0, 0.11, 0.04, 'sine');
  } else if (kind === 'combo') {
    note(523.25, 0, 0.22, 0.055, 'triangle');
    note(659.25, 0.05, 0.24, 0.055, 'triangle');
    note(783.99, 0.1, 0.28, 0.065, 'sine');
    note(1046.5, 0.16, 0.36, 0.06, 'sine');
  } else {
    note(440, 0, 0.08, 0.028, 'sine');
  }
}
