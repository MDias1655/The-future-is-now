'use client';

import {useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createVolumeFade, cueVolume, MUSIC_CUES, type MusicCue} from './music-cues';
import './music-player.css';

export type YouTubeTrack = 'europe' | 'matchday';

type YouTubeMusicPlayerProps = {
  track: YouTubeTrack;
  onTrackChange: (track: YouTubeTrack) => void;
  suspended: boolean;
  onClose: () => void;
  onLocalTrack: () => void;
  onStop?: () => void;
  onExpand?: () => void;
  compact?: boolean;
  intent?: boolean;
  onIntentChange?: (intent: boolean) => void;
  cue?: MusicCue;
  sceneKey?: string;
  playRequest?: number;
  continuous?: boolean;
};

type Phase = 'loading' | 'ready' | 'starting' | 'playing' | 'paused' | 'ended' | 'blocked' | 'error';
type PauseReason = 'suspension' | 'manual' | null;
type YouTubePlayer = {
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (volume: number) => void;
  getVolume?: () => number;
  getPlayerState: () => number;
  destroy: () => void;
};
type PlayerReadyEvent = {target: YouTubePlayer};
type PlayerEvent = PlayerReadyEvent & {data: number};
type YouTubeAPI = {
  Player: new (element: HTMLElement, options: {
    events: {
      onReady: (event: PlayerReadyEvent) => void;
      onStateChange: (event: PlayerEvent) => void;
      onError: (event: PlayerEvent) => void;
      onAutoplayBlocked: () => void;
    };
  }) => YouTubePlayer;
};
type YouTubeWindow = Window & {
  YT?: YouTubeAPI;
  onYouTubeIframeAPIReady?: () => void;
};

const TRACKS = {
  europe: {label: 'Europe · The Final Countdown', videoId: '9jK-NcRmVcw'},
  matchday: {label: 'Mon DJ · Matchday (Ale Ale Ale)', videoId: 'shPazGta6rQ'},
} as const;

let apiPromise: Promise<YouTubeAPI> | null = null;

function loadYouTubeAPI(): Promise<YouTubeAPI> {
  const win = window as YouTubeWindow;
  if (win.YT?.Player) return Promise.resolve(win.YT);
  if (apiPromise) return apiPromise;

  const attempt = new Promise<YouTubeAPI>((resolve, reject) => {
    const previousReady = win.onYouTubeIframeAPIReady;
    let script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    const ownScript = !script;
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
    }
    const apiScript = script;
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      if (!error && !win.YT?.Player) return;
      settled = true;
      window.clearTimeout(timeout);
      apiScript.removeEventListener('error', failed);
      apiScript.removeEventListener('load', loaded);
      if (win.onYouTubeIframeAPIReady === ready) win.onYouTubeIframeAPIReady = previousReady;
      if (error) {
        if (ownScript) apiScript.remove();
        reject(error);
      } else {
        resolve(win.YT!);
      }
    };
    const ready = () => {
      try { previousReady?.(); } finally { finish(); }
    };
    const failed = () => finish(new Error('Não foi possível carregar o leitor.'));
    const loaded = () => { if (win.YT?.Player) finish(); };
    const timeout = window.setTimeout(failed, 15000);
    win.onYouTubeIframeAPIReady = ready;
    apiScript.addEventListener('error', failed);
    apiScript.addEventListener('load', loaded);
    if (ownScript) document.head.appendChild(apiScript);
  });
  apiPromise = attempt;
  void attempt.catch(() => { if (apiPromise === attempt) apiPromise = null; });
  return attempt;
}

export default function YouTubeMusicPlayer({
  track, onTrackChange, suspended, onClose, onLocalTrack, onStop, onExpand,
  compact = false, intent, onIntentChange, cue = 'entrada', sceneKey = '',
  playRequest = 0, continuous = false,
}: YouTubeMusicPlayerProps) {
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const ready = useRef(false);
  const closed = useRef(false);
  const failed = useRef(false);
  const blocked = useRef(false);
  const latest = useRef({track, onTrackChange, suspended, continuous, cue, onIntentChange});
  const generation = useRef(0);
  const wanted = useRef(intent ?? (playRequest > 0));
  const handledRequest = useRef(playRequest);
  const handledIntent = useRef(intent);
  const playPending = useRef(false);
  const pauseReason = useRef<PauseReason>(null);
  const volumeRef = useRef(40);
  const effectiveVolume = useRef(0);
  const volumeScene = useRef<{key: string; generation: number} | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [wantsToPlay, setWantsToPlay] = useState(intent ?? (playRequest > 0));
  const [volume, setVolume] = useState(40);
  const [message, setMessage] = useState('A carregar a música…');
  const [attempt, setAttempt] = useState(0);

  // Update before browser events, without exposing an uncommitted React render
  // to callbacks belonging to the currently visible YouTube player.
  useLayoutEffect(() => {
    latest.current = {track, onTrackChange, suspended, continuous, cue, onIntentChange};
  }, [track, onTrackChange, suspended, continuous, cue, onIntentChange]);

  const writeVolume = useCallback((value: number) => {
    effectiveVolume.current = Math.max(0, Math.min(100, value));
    if (!ready.current || !player.current || closed.current) return;
    try { player.current.setVolume(Math.round(effectiveVolume.current)); } catch { /* Safe during player replacement. */ }
  }, []);

  const volumeFade = useMemo(() => createVolumeFade(() => {
    if (ready.current && player.current?.getVolume) {
      try {
        const value = player.current.getVolume();
        if (Number.isFinite(value)) return value;
      } catch { /* The last applied volume is enough while the iframe changes. */ }
    }
    return effectiveVolume.current;
  }, writeVolume), [writeVolume]);

  const setWanted = useCallback((value: boolean) => {
    const changed = wanted.current !== value;
    wanted.current = value;
    setWantsToPlay(value);
    if (changed) latest.current.onIntentChange?.(value);
  }, []);

  const fail = useCallback((text: string) => {
    if (closed.current || failed.current) return;
    failed.current = true;
    volumeFade.cancel();
    blocked.current = false;
    playPending.current = false;
    setWanted(false);
    pauseReason.current = null;
    setPhase('error');
    setMessage(text);
    try { player.current?.pauseVideo(); } catch { /* The external player may already be gone. */ }
  }, [setWanted, volumeFade]);

  const playNow = useCallback(() => {
    if (!wanted.current || !ready.current || !player.current || latest.current.suspended ||
      closed.current || failed.current || blocked.current || playPending.current) return;
    try {
      // Repeated presentation renders must not issue repeated playback requests.
      if (player.current.getPlayerState() === 1 && !pauseReason.current) return;
      volumeFade.cancel();
      writeVolume(0);
      playPending.current = true;
      setPhase('starting');
      setMessage('A iniciar a música…');
      player.current.playVideo();
    } catch {
      fail('Não foi possível iniciar a música. Podes abri-la no YouTube.');
    }
  }, [fail, volumeFade, writeVolume]);

  const pauseNow = useCallback((reason: Exclude<PauseReason, null>) => {
    volumeFade.cancel();
    writeVolume(0);
    const wasStarting = playPending.current;
    playPending.current = false;
    setPhase('paused');
    setMessage('Música em pausa.');
    if (!ready.current || !player.current || closed.current) return;
    try {
      // One outstanding pause is enough. Its acknowledgement can arrive after
      // suspension has ended or a newer explicit request has been made.
      if (pauseReason.current) {
        if (reason === 'manual') pauseReason.current = 'manual';
        return;
      }
      if (wasStarting || [1, 3].includes(player.current.getPlayerState())) {
        pauseReason.current = reason;
        player.current.pauseVideo();
      }
    } catch {
      fail('Não foi possível controlar a música. Podes fechar o leitor e tentar novamente.');
    }
  }, [fail, volumeFade, writeVolume]);

  const requestPlayback = useCallback(() => {
    if (closed.current) return;
    setWanted(true);
    blocked.current = false;
    if (failed.current) {
      // Retry only after an explicit action, never on a timer or onError.
      generation.current += 1;
      ready.current = false;
      setPhase('loading');
      setMessage('A carregar a música…');
      setAttempt(value => value + 1);
    } else if (latest.current.suspended) {
      pauseNow('suspension');
    } else {
      playNow();
    }
  }, [pauseNow, playNow, setWanted]);

  const chooseTrack = useCallback((next: YouTubeTrack) => {
    if (next === latest.current.track || closed.current) return;
    // Invalidate the outgoing player's callbacks before pausing it. Keep the
    // user's intention so the replacement either starts or only cues the track.
    generation.current += 1;
    volumeFade.cancel();
    ready.current = false;
    playPending.current = false;
    pauseReason.current = null;
    setPhase('loading');
    setMessage('A carregar a música…');
    try { player.current?.pauseVideo(); } catch { /* Cleanup destroys this player. */ }
    latest.current.onTrackChange(next);
  }, [volumeFade]);

  useEffect(() => {
    closed.current = false;
    return () => { closed.current = true; volumeFade.cancel(); };
  }, [volumeFade]);

  useEffect(() => {
    let disposed = false;
    let created: YouTubePlayer | null = null;
    let readyTimeout: number | undefined;
    const mount = host.current;
    if (!mount || closed.current) return;
    const currentGeneration = ++generation.current;
    const active = () => !disposed && !closed.current &&
      generation.current === currentGeneration && latest.current.track === track;
    failed.current = false;
    volumeFade.cancel();
    volumeScene.current = null;
    blocked.current = false;
    ready.current = false;
    playPending.current = false;
    pauseReason.current = null;
    setPhase('loading');
    setMessage('A carregar a música…');

    void loadYouTubeAPI().then(api => {
      if (!active()) return;
      const iframe = document.createElement('iframe');
      iframe.title = TRACKS[track].label;
      iframe.width = '100%';
      iframe.height = '220';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.allowFullscreen = true;
      const params = new URLSearchParams({
        enablejsapi: '1', autoplay: '0', playsinline: '1', controls: '1', rel: '0',
        origin: window.location.origin,
      });
      iframe.src = `https://www.youtube.com/embed/${TRACKS[track].videoId}?${params}`;
      mount.replaceChildren(iframe);
      let hasPlayed = false;
      let endedHandled = false;
      readyTimeout = window.setTimeout(() => {
        if (active() && !ready.current) fail('O leitor não respondeu. Podes tentar novamente ou abrir a música no YouTube.');
      }, 18000);

      created = new api.Player(iframe, {events: {
        onReady(event) {
          if (!active() || failed.current) return;
          window.clearTimeout(readyTimeout);
          player.current = event.target;
          ready.current = true;
          try {
            writeVolume(0);
            // Opening the panel manually only prepares the music. An explicit
            // request survives loading, track changes and temporary suspension.
            event.target.cueVideoById(TRACKS[track].videoId);
          } catch {
            fail('Não foi possível preparar a música. Podes tentar novamente ou abri-la no YouTube.');
            return;
          }
          if (!active() || failed.current) return;
          setPhase('ready');
          setMessage('Carrega em Ouvir para começar.');
          if (wanted.current && latest.current.suspended) pauseNow('suspension');
          else playNow();
        },
        onStateChange(event) {
          if (!active()) return;
          if (failed.current) {
            if (event.data === 1 || event.data === 3) {
              try { event.target.pauseVideo(); } catch { /* The error message stays visible. */ }
            }
            return;
          }
          if (event.data === 1 || event.data === 3) {
            if (latest.current.suspended) {
              pauseNow(wanted.current ? 'suspension' : 'manual');
              return;
            }
            // A late PLAYING/BUFFERING event must not undo the manual pause
            // that is still waiting for its PAUSED acknowledgement.
            if (pauseReason.current === 'manual' && !wanted.current) {
              return;
            }
            blocked.current = false;
            setWanted(true);
            playPending.current = event.data === 3;
            if (event.data === 1) {
              hasPlayed = true;
              endedHandled = false;
            }
            setPhase(event.data === 1 ? 'playing' : 'starting');
            setMessage(event.data === 1 ? 'A tocar.' : 'A carregar a música…');
          } else if (event.data === 2) {
            const reason = pauseReason.current;
            pauseReason.current = null;
            playPending.current = false;
            if (blocked.current) return;
            // Do not let an old automatic/manual pause cancel a newer request.
            if (reason && wanted.current && !latest.current.suspended) {
              playNow();
              return;
            }
            volumeFade.cancel();
            setPhase('paused');
            setMessage('Música em pausa.');
            if (!reason && !latest.current.suspended) {
              // The native YouTube pause control also cancels automatic resume.
              setWanted(false);
            }
          } else if (event.data === 0) {
            // Some failed/aborted loads emit ENDED without ever playing. They
            // must not start a loop of track changes or automatic retries.
            if (!hasPlayed || endedHandled || blocked.current) return;
            volumeFade.cancel();
            endedHandled = true;
            playPending.current = false;
            pauseReason.current = null;
            if (latest.current.continuous && wanted.current) {
              chooseTrack(track === 'matchday' ? 'europe' : 'matchday');
            } else if (wanted.current) {
              setWanted(false);
              setPhase('ended');
              setMessage('A música terminou. Podes ouvi-la novamente.');
            }
          } else if (event.data === 5 && !wanted.current && !blocked.current && !pauseReason.current) {
            setPhase('ready');
            setMessage('Carrega em Ouvir para começar.');
          }
        },
        onError(event) {
          if (!active()) return;
          const unavailable = [100, 101, 150].includes(event.data);
          fail(unavailable
            ? 'Esta música não está disponível no leitor. Podes abri-la no YouTube.'
            : 'Não foi possível reproduzir a música. Podes tentar novamente ou abri-la no YouTube.');
        },
        onAutoplayBlocked() {
          if (!active() || failed.current || !wanted.current) return;
          volumeFade.cancel();
          blocked.current = true;
          playPending.current = false;
          setWanted(false);
          pauseReason.current = null;
          setPhase('blocked');
          setMessage('O navegador bloqueou o início da música. Carrega em Ouvir ou no botão do vídeo para a iniciar.');
        },
      }});
      if (active()) player.current = created;
      else {
        try { created.destroy(); } catch { /* A close can happen during initialization. */ }
      }
    }).catch(() => {
      if (active()) fail('Não foi possível carregar a música. Podes ouvi-la no YouTube.');
    });

    return () => {
      disposed = true;
      volumeFade.cancel();
      volumeScene.current = null;
      ready.current = false;
      playPending.current = false;
      pauseReason.current = null;
      window.clearTimeout(readyTimeout);
      if (player.current === created) player.current = null;
      try { created?.destroy(); } catch { /* Safe after a close or failed load. */ }
      mount.replaceChildren();
    };
  }, [track, attempt, chooseTrack, fail, pauseNow, playNow, setWanted, volumeFade, writeVolume]);

  useEffect(() => {
    const newRequest = playRequest !== handledRequest.current;
    const changedIntent = intent !== handledIntent.current;
    handledRequest.current = playRequest;
    handledIntent.current = intent;
    if (changedIntent && intent === false) {
      setWanted(false);
      volumeFade.cancel();
      // Retain a useful error/blocking notice when the wrapper acknowledges it.
      if (!failed.current && !blocked.current) pauseNow('manual');
      return;
    }
    if ((newRequest && playRequest > 0) || (changedIntent && intent === true)) requestPlayback();
  }, [playRequest, intent, pauseNow, requestPlayback, setWanted, volumeFade]);

  useEffect(() => {
    if (closed.current || failed.current || blocked.current) return;
    if (suspended) {
      if (wanted.current) pauseNow('suspension');
    } else if (wanted.current) {
      playNow();
    }
  }, [suspended, pauseNow, playNow]);

  useEffect(() => {
    if (phase !== 'playing' || suspended || !wanted.current || !ready.current ||
      failed.current || blocked.current || closed.current) {
      volumeFade.cancel();
      volumeScene.current = null;
      return;
    }
    const previous = volumeScene.current;
    const currentGeneration = generation.current;
    const nextScene = previous?.generation === currentGeneration && previous.key !== sceneKey;
    volumeScene.current = {key: sceneKey, generation: currentGeneration};
    const target = cueVolume(volumeRef.current, cue);
    if (nextScene) {
      // Keep the song's position. Only its level follows a slide transition.
      volumeFade.to(Math.min(volumeRef.current, target + 8), 180, () => {
        if (generation.current === currentGeneration && wanted.current && !latest.current.suspended &&
          !failed.current && !blocked.current && !closed.current) volumeFade.to(target, 800);
      });
    } else {
      volumeFade.to(target, 800);
    }
    return () => volumeFade.cancel();
  }, [cue, sceneKey, phase, suspended, volume, volumeFade]);

  useEffect(() => {
    if (phase !== 'starting' || suspended) return;
    const currentGeneration = generation.current;
    const timer = window.setTimeout(() => {
      if (generation.current === currentGeneration && wanted.current && !latest.current.suspended && !closed.current) {
        fail('A música não começou a tocar. Podes tentar novamente ou abri-la no YouTube.');
      }
    }, 20000);
    return () => window.clearTimeout(timer);
  }, [phase, suspended, track, attempt, fail]);

  function togglePlayback() {
    if (wanted.current) {
      setWanted(false);
      pauseNow('manual');
    } else {
      requestPlayback();
    }
  }

  function changeVolume(value: number) {
    volumeRef.current = value;
    setVolume(value);
  }

  function stopPlayback() {
    setWanted(false);
    pauseNow('manual');
    onStop?.();
  }

  const notice = phase === 'error' || phase === 'blocked' ? message : suspended && wantsToPlay
    ? 'A música fica em pausa enquanto o vídeo ou avatar da apresentação toca. Retoma no final.'
    : message;

  return <section className={`presentation-music${compact ? ' presentation-music--compact' : ''}`} aria-labelledby={`${id}-title`}>
    <div className={`presentation-music-copy${compact ? ' presentation-music-compact-copy' : ''}`}>
      <div className="presentation-music-heading">
        <h2 id={`${id}-title`} className={compact ? 'presentation-music-compact-title' : undefined}>
          {compact ? TRACKS[track].label : 'Música da apresentação · YouTube'}
        </h2>
        <button type="button" className="presentation-music-close" onClick={compact ? onExpand : onClose}>
          {compact ? 'Opções' : 'Recolher opções'}
        </button>
      </div>
      {!compact && <div className="presentation-music-tracks" role="group" aria-label="Escolher música">
        <button type="button" aria-pressed={false} onClick={onLocalTrack}>Instrumental da apresentação</button>
        {(Object.keys(TRACKS) as YouTubeTrack[]).map(key => <button type="button" key={key}
          aria-pressed={track === key} onClick={() => chooseTrack(key)}>{TRACKS[key].label} (YouTube)</button>)}
      </div>}
      <div className={compact ? 'presentation-music-compact-actions' : 'presentation-music-controls'}>
        <button type="button" className="presentation-music-play" onClick={togglePlayback}>
          {suspended && wantsToPlay ? 'Manter em pausa' : wantsToPlay ? 'Pausar' : 'Ouvir'}
        </button>
        <button type="button" onClick={stopPlayback}>Parar música</button>
        {!compact && <label className="presentation-music-volume" htmlFor={`${id}-volume`}>
          <span>Volume <output>{volume}%</output></span>
          <input id={`${id}-volume`} type="range" min="0" max="100" step="1" value={volume}
            onChange={event => changeVolume(Number(event.currentTarget.value))} aria-label="Volume da música" />
        </label>}
      </div>
      <p className={`presentation-music-status${compact ? ' presentation-music-compact-status' : ''}`} role="status" aria-live="polite">{notice}</p>
      {!compact && <p className="presentation-music-status">Som coordenado · {MUSIC_CUES[cue].label}</p>}
      {(!compact || phase === 'error' || phase === 'blocked') && <div className="presentation-music-links">
        <a href={`https://www.youtube.com/watch?v=${TRACKS[track].videoId}`} target="_blank" rel="noopener">Abrir no YouTube</a>
        {phase === 'error' && <button type="button" onClick={requestPlayback}>Tentar novamente</button>}
      </div>}
    </div>
    <div className="presentation-music-screen" ref={host} aria-label={`Leitor de ${TRACKS[track].label}`} />
  </section>;
}
