export type MusicCue = 'entrada' | 'contributos' | 'aprendizagens' | 'agradecimentos' | 'final' | 'momentos';

export const MUSIC_CUES: Record<MusicCue, {label: string; gain: number}> = {
  entrada: {label: 'Entrada', gain: 1},
  contributos: {label: 'Contributos', gain: .72},
  aprendizagens: {label: 'Aprendizagens', gain: .52},
  agradecimentos: {label: 'Agradecimentos', gain: .82},
  final: {label: 'Final', gain: 1},
  momentos: {label: 'Momentos com a equipa', gain: .9},
};

export function cueVolume(volume: number, cue: MusicCue): number {
  return Math.round(Math.max(0, Math.min(100, volume)) * MUSIC_CUES[cue].gain);
}

// Volume transitions share the same scale for native audio and YouTube: 0–100.
export function createVolumeFade(read: () => number, write: (value: number) => void) {
  let frame = 0;
  let revision = 0;
  const cancel = () => { revision += 1; if (frame) cancelAnimationFrame(frame); frame = 0; };
  return {
    cancel,
    to(target: number, duration = 800, done?: () => void) {
      cancel();
      const current = revision;
      const from = Math.max(0, Math.min(100, read()));
      const to = Math.max(0, Math.min(100, target));
      const started = performance.now();
      const tick = (now: number) => {
        if (current !== revision) return;
        const progress = duration > 0 ? Math.min(1, (now - started) / duration) : 1;
        const ease = progress * progress * (3 - 2 * progress);
        write(from + (to - from) * ease);
        if (progress < 1) frame = requestAnimationFrame(tick);
        else { frame = 0; done?.(); }
      };
      frame = requestAnimationFrame(tick);
    },
  };
}
