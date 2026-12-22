'use client';

import {forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState} from 'react';
import YouTubeMusicPlayer, {type YouTubeTrack} from './youtube-player';
import {MUSIC_CUES, createVolumeFade, cueVolume, type MusicCue} from './music-cues';
import './music-player.css';

export type MusicTrack = 'instrumental' | YouTubeTrack;
export type MusicPlayerHandle = {start: (deferUntilVideo?: boolean) => void; stop: () => void};

type MusicPlayerProps = {
  open: boolean;
  active: boolean;
  cue: MusicCue;
  sceneKey: string;
  track: MusicTrack;
  onTrackChange: (track: MusicTrack) => void;
  suspended: boolean;
  onClose: () => void;
  onOpen: () => void;
  playRequest?: number;
  continuous?: boolean;
};
type Phase = 'ready' | 'starting' | 'playing' | 'paused' | 'error';

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const MusicPlayer = forwardRef<MusicPlayerHandle, MusicPlayerProps>(function MusicPlayer({
  open, active, cue, sceneKey, track, onTrackChange, suspended, onClose, onOpen,
  playRequest = 0, continuous = false,
}, ref) {
  const id = useId();
  const audio = useRef<HTMLAudioElement>(null);
  const latest = useRef({track, suspended, cue});
  const mounted = useRef(true);
  const wanted = useRef(false);
  const preparing = useRef(false);
  const playPending = useRef(false);
  const deferred = useRef(false);
  const sawSuspension = useRef(false);
  const generation = useRef(0);
  const automaticPause = useRef(false);
  const failed = useRef(false);
  const sounding = useRef(false);
  const fadeOnPlayback = useRef(false);
  const volumeRef = useRef(40);
  const fade = useRef<ReturnType<typeof createVolumeFade> | null>(null);
  const previousScene = useRef({cue, sceneKey});
  const handledRequest = useRef(0);
  const gestureRequest = useRef(false);
  const [youtubeRequest, setYoutubeRequest] = useState(0);
  const [wantsToPlay, setWantsToPlay] = useState(false);
  const [retainedControls, setRetainedControls] = useState(false);
  const [waitingForVideo, setWaitingForVideo] = useState(false);
  const [volume, setVolume] = useState(40);
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [message, setMessage] = useState('Carrega em Ouvir para começar.');

  const setWanted = useCallback((value: boolean) => {
    wanted.current = value;
    setWantsToPlay(value);
    if (value) setRetainedControls(true);
  }, []);

  // Control visibility is independent of playback. Only explicit intent,
  // the selected source and presentation voices decide whether audio may play.
  const mayPlay = useCallback(() => mounted.current && wanted.current &&
    latest.current.track === 'instrumental' && !latest.current.suspended && !deferred.current, []);
  const targetVolume = useCallback(() => cueVolume(volumeRef.current, latest.current.cue), []);
  const getFade = useCallback(() => {
    if (!fade.current) {
      fade.current = createVolumeFade(
        () => (audio.current?.volume ?? 0) * 100,
        value => {
          if (audio.current && mayPlay() && !preparing.current) {
            audio.current.volume = Math.max(0, Math.min(volumeRef.current, value)) / 100;
          }
        },
      );
    }
    return fade.current;
  }, [mayPlay]);

  const failPlayback = useCallback((error?: unknown) => {
    if (!mounted.current) return;
    generation.current += 1;
    fade.current?.cancel();
    preparing.current = false;
    playPending.current = false;
    sounding.current = false;
    fadeOnPlayback.current = false;
    failed.current = true;
    setWanted(false);
    automaticPause.current = true;
    audio.current?.pause();
    setPhase('error');
    const name = error && typeof error === 'object' && 'name' in error ? error.name : '';
    setMessage(name === 'NotAllowedError'
      ? 'O navegador bloqueou o áudio. Carrega em Ouvir para iniciar o instrumental.'
      : 'Não foi possível iniciar o instrumental. Carrega em Ouvir para tentar novamente ou abre o ficheiro de áudio.');
  }, [setWanted]);

  const playLocal = useCallback(() => {
    const element = audio.current;
    if (!element || !mayPlay() || preparing.current || playPending.current || failed.current) return;
    if (!element.paused && !element.ended) return;
    const request = ++generation.current;
    fade.current?.cancel();
    playPending.current = true;
    fadeOnPlayback.current = true;
    element.volume = 0;
    element.muted = false;
    setPhase('starting');
    setMessage('A iniciar o instrumental…');
    try {
      void element.play().then(() => {
        if (!mounted.current || request !== generation.current) return;
        playPending.current = false;
        if (!mayPlay()) {
          fade.current?.cancel();
          automaticPause.current = true;
          element.pause();
        }
        // Media events/time progression, not the promise, confirm playback.
      }).catch(error => {
        if (mounted.current && request === generation.current) failPlayback(error);
      });
    } catch (error) {
      if (request === generation.current) failPlayback(error);
    }
  }, [failPlayback, mayPlay]);

  const pauseLocal = useCallback((automatic: boolean, keepSilentPreparation = false) => {
    fade.current?.cancel();
    sounding.current = false;
    fadeOnPlayback.current = false;
    // The silent gesture-unlock may finish while a presentation video plays.
    if (automatic && preparing.current && keepSilentPreparation) return;
    generation.current += 1;
    preparing.current = false;
    playPending.current = false;
    automaticPause.current = automatic;
    const element = audio.current;
    element?.pause();
    if (element) {
      element.volume = 0;
      element.muted = false;
    }
    if (!failed.current) {
      setPhase('paused');
      setMessage('Instrumental em pausa.');
    }
  }, []);

  const prepareLocal = useCallback(() => {
    const element = audio.current;
    if (!element || !mounted.current) return;
    const request = ++generation.current;
    fade.current?.cancel();
    preparing.current = true;
    playPending.current = false;
    sounding.current = false;
    automaticPause.current = true;
    element.pause();
    element.volume = 0;
    element.muted = true;
    setPhase('starting');
    setMessage('A preparar o instrumental…');
    try {
      // Called synchronously in Iniciar/Ouvir or an intentional source change.
      void element.play().then(() => {
        if (!mounted.current || request !== generation.current) return;
        automaticPause.current = true;
        element.pause();
        preparing.current = false;
        element.muted = false;
        element.volume = 0;
        setPhase('paused');
        setMessage('Instrumental preparado. Retoma depois do vídeo.');
        if (mayPlay()) playLocal();
      }).catch(error => {
        if (mounted.current && request === generation.current) failPlayback(error);
      });
    } catch (error) {
      if (request === generation.current) failPlayback(error);
    }
  }, [failPlayback, mayPlay, playLocal]);

  const pauseMusic = useCallback(() => {
    setWanted(false);
    deferred.current = false;
    sawSuspension.current = false;
    setWaitingForVideo(false);
    pauseLocal(false);
  }, [pauseLocal, setWanted]);

  const stopMusic = useCallback(() => {
    pauseMusic();
    setRetainedControls(false);
  }, [pauseMusic]);

  const begin = useCallback((deferUntilVideo = false) => {
    if (!mounted.current) return;
    failed.current = false;
    setWanted(true);
    deferred.current = deferUntilVideo;
    sawSuspension.current = latest.current.suspended;
    setWaitingForVideo(deferUntilVideo);
    if (latest.current.track !== 'instrumental') {
      pauseLocal(true);
      // Only a new explicit request changes this counter. Source/slide changes
      // inherit intent, so an earlier request cannot undo a later manual pause.
      setYoutubeRequest(value => value + 1);
    } else if (deferUntilVideo || latest.current.suspended || preparing.current) {
      prepareLocal();
    } else {
      playLocal();
    }
  }, [pauseLocal, playLocal, prepareLocal, setWanted]);

  useImperativeHandle(ref, () => ({
    start(deferUntilVideo = false) {
      gestureRequest.current = true;
      begin(deferUntilVideo);
    },
    stop: stopMusic,
  }), [begin, stopMusic]);

  useLayoutEffect(() => {
    latest.current = {track, suspended, cue};
    if (deferred.current && suspended) sawSuspension.current = true;
    if (deferred.current && sawSuspension.current && !suspended) {
      deferred.current = false;
      setWaitingForVideo(false);
    }
    if (track !== 'instrumental') {
      pauseLocal(true);
    } else if (suspended || deferred.current) {
      if (wanted.current) pauseLocal(true, true);
    } else if (wanted.current) {
      playLocal();
    }
  }, [track, suspended, cue, pauseLocal, playLocal]);

  useLayoutEffect(() => {
    const sceneChanged = previousScene.current.sceneKey !== sceneKey;
    const cueChanged = previousScene.current.cue !== cue;
    previousScene.current = {cue, sceneKey};
    if ((!sceneChanged && !cueChanged) || !mayPlay() || !sounding.current || preparing.current) return;
    const transition = getFade();
    const request = generation.current;
    if (sceneChanged) {
      const peak = Math.min(volumeRef.current, targetVolume() + 8);
      transition.to(peak, 180, () => {
        if (request === generation.current && mayPlay() && sounding.current) {
          transition.to(targetVolume(), 800);
        }
      });
    } else {
      transition.to(targetVolume(), 800);
    }
  }, [cue, sceneKey, getFade, mayPlay, targetVolume]);

  useEffect(() => {
    if (playRequest === handledRequest.current) return;
    handledRequest.current = playRequest;
    if (gestureRequest.current) {
      gestureRequest.current = false;
      return;
    }
    if (playRequest > 0) begin(suspended);
  }, [playRequest, suspended, begin]);

  useEffect(() => {
    mounted.current = true;
    const element = audio.current;
    return () => {
      mounted.current = false;
      generation.current += 1;
      fade.current?.cancel();
      element?.pause();
    };
  }, []);

  function chooseTrack(next: MusicTrack) {
    if (next === track) return;
    const continuePlaying = wanted.current;
    pauseLocal(true);
    onTrackChange(next);
    if (next === 'instrumental' && continuePlaying) {
      failed.current = false;
      prepareLocal();
    }
  }

  function reportPlayback() {
    const element = audio.current;
    if (!element || preparing.current || element.paused) return;
    if (!mayPlay()) {
      pauseLocal(true);
      return;
    }
    playPending.current = false;
    sounding.current = true;
    setPhase('playing');
    if (fadeOnPlayback.current) {
      fadeOnPlayback.current = false;
      getFade().to(targetVolume(), 800);
    }
  }

  function togglePlayback() {
    if (wanted.current) pauseMusic();
    else begin(false);
  }

  const audioElement = <audio ref={audio} src="./assets/musica.mp3" preload="auto" loop
    data-presentation-music="instrumental" aria-label="Instrumental da apresentação"
    onPlaying={reportPlayback}
    onTimeUpdate={event => {
      if (preparing.current) return;
      setElapsed(event.currentTarget.currentTime);
      if (event.currentTarget.currentTime > 0) reportPlayback();
    }}
    onPause={event => {
      if (!event.currentTarget.paused || preparing.current) return;
      fade.current?.cancel();
      sounding.current = false;
      fadeOnPlayback.current = false;
      if (failed.current) return;
      const automatic = automaticPause.current;
      automaticPause.current = false;
      if (!automatic && mayPlay()) setWanted(false);
      setPhase('paused');
      setMessage('Instrumental em pausa.');
    }}
    onWaiting={() => {
      if (wanted.current && !preparing.current && mayPlay()) {
        sounding.current = false;
        setPhase('starting');
        setMessage('A carregar o instrumental…');
      }
    }}
    onError={() => {
      if (latest.current.track === 'instrumental') failPlayback();
    }} />;

  const holdingForVoice = suspended || waitingForVideo;
  const status = phase === 'error' ? message : wantsToPlay && holdingForVoice
    ? 'Em pausa durante o vídeo ou avatar. Retoma suavemente no final.'
    : phase === 'playing'
      ? `${volume === 0 ? 'Reprodução sem som' : 'A tocar'} · ${clock(elapsed)} · ${MUSIC_CUES[cue].label}.`
      : message;
  const showControls = open || active || wantsToPlay || retainedControls;

  // Keep the native audio and selected YouTube player mounted when options
  // collapse. A slide transition changes volume only, never currentTime.
  return <>{audioElement}{showControls && (track !== 'instrumental'
    ? <YouTubeMusicPlayer track={track} onTrackChange={chooseTrack} suspended={holdingForVoice}
      playRequest={wantsToPlay ? youtubeRequest : 0} continuous={continuous} onClose={onClose} onStop={stopMusic}
      onLocalTrack={() => chooseTrack('instrumental')} cue={cue} sceneKey={sceneKey}
      compact={!open} onExpand={onOpen} intent={wantsToPlay} onIntentChange={setWanted} />
    : <section className={`presentation-music presentation-music--local${open ? '' : ' presentation-music--compact'}`}
      aria-labelledby={`${id}-title`}>
      {open ? <div className="presentation-music-copy">
        <div className="presentation-music-heading">
          <h2 id={`${id}-title`}>Música da apresentação</h2>
          <button type="button" className="presentation-music-close" onClick={onClose}>Recolher opções</button>
        </div>
        <div className="presentation-music-tracks" role="group" aria-label="Escolher música">
          <button type="button" aria-pressed={true}>Instrumental da apresentação</button>
          <button type="button" aria-pressed={false} onClick={() => chooseTrack('europe')}>Europe · The Final Countdown (YouTube)</button>
          <button type="button" aria-pressed={false} onClick={() => chooseTrack('matchday')}>Mon DJ · Matchday (Ale Ale Ale) (YouTube)</button>
        </div>
        <p className="presentation-music-description">Instrumental da abertura · acompanha os slides · {MUSIC_CUES[cue].label}.</p>
        <div className="presentation-music-controls">
          <button type="button" className="presentation-music-play" onClick={togglePlayback}>{wantsToPlay ? 'Pausar' : 'Ouvir'}</button>
          <label className="presentation-music-volume" htmlFor={`${id}-volume`}>
            <span>Volume máximo <output>{volume}%</output></span>
            <input id={`${id}-volume`} type="range" min="0" max="100" step="1" value={volume}
              onChange={event => {
                const next = Number(event.currentTarget.value);
                volumeRef.current = next;
                setVolume(next);
                fade.current?.cancel();
                if (mayPlay() && sounding.current && !preparing.current) getFade().to(targetVolume(), 300);
              }} aria-label="Volume máximo do instrumental" />
          </label>
          <button type="button" className="presentation-music-stop" onClick={stopMusic}>Parar música</button>
        </div>
        <p className="presentation-music-status" role="status" aria-live={phase === 'playing' ? 'off' : 'polite'}>{status}</p>
        <div className="presentation-music-links">
          <a href="./assets/musica.mp3" target="_blank" rel="noopener">Abrir ficheiro de áudio</a>
        </div>
      </div> : <>
        <div className="presentation-music-copy presentation-music-compact-copy">
          <h2 id={`${id}-title`} className="presentation-music-compact-title">Instrumental da apresentação</h2>
          <p className="presentation-music-status presentation-music-compact-status" role="status"
            aria-live={phase === 'playing' ? 'off' : 'polite'}>{status}</p>
        </div>
        <div className="presentation-music-compact-actions">
          <button type="button" className="presentation-music-play" onClick={togglePlayback}>{wantsToPlay ? 'Pausar' : 'Ouvir'}</button>
          <button type="button" className="presentation-music-close" onClick={onOpen}>Opções</button>
          <button type="button" className="presentation-music-stop" onClick={stopMusic}>Parar música</button>
        </div>
      </>}
    </section>)}</>;
});

export default MusicPlayer;
