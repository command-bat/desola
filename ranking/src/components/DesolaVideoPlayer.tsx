'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface DesolaVideoPlayerProps {
  src: string;
  poster?: string;
  autoPlay?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  topOverlay?: React.ReactNode;
  compactControls?: boolean;
  className?: string;
}

const PLAYBACK_RATES = [1, 1.25, 1.5, 2, 0.5] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

export function DesolaVideoPlayer({
  src,
  poster,
  autoPlay = false,
  preload = 'metadata',
  topOverlay,
  compactControls = false,
  className = '',
}: DesolaVideoPlayerProps) {
  const playerId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState(0);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();
    const video = videoRef.current;
    if (!video || video.paused || video.ended || isScrubbing) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2200);
  }, [clearHideTimer, isScrubbing]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  // Pause this player if another DesolaVideoPlayer starts playing
  useEffect(() => {
    const onOtherPlay = (event: Event) => {
      const custom = event as CustomEvent<{ id?: string }>;
      if (custom.detail?.id && custom.detail.id !== playerId) {
        const video = videoRef.current;
        if (video && !video.paused) {
          video.pause();
        }
      }
    };
    window.addEventListener('desola:video-play', onOtherPlay);
    return () => window.removeEventListener('desola:video-play', onOtherPlay);
  }, [playerId]);

  // Track fullscreen changes
  useEffect(() => {
    const onFullscreenChange = () => {
      const fsElement = document.fullscreenElement;
      setIsFullscreen(Boolean(fsElement && fsElement === containerRef.current));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      if (video.ended) {
        video.currentTime = 0;
      }
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    revealControls();
  }, [revealControls]);

  const skipBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const maxTime = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const target = Math.max(0, Math.min(maxTime || video.currentTime + delta, video.currentTime + delta));
      video.currentTime = target;
      setCurrentTime(target);
      revealControls();
    },
    [revealControls]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      const restored = volume > 0 ? volume : 0.6;
      video.muted = false;
      video.volume = restored;
      setIsMuted(false);
      setVolume(restored);
    } else {
      video.muted = true;
      setIsMuted(true);
    }
    revealControls();
  }, [revealControls, volume]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.max(0, Math.min(1, nextVol));
      video.volume = clamped;
      video.muted = clamped === 0;
      setVolume(clamped);
      setIsMuted(clamped === 0);
      revealControls();
    },
    [revealControls]
  );

  const cyclePlaybackRate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const idx = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    video.playbackRate = nextRate;
    setPlaybackRate(nextRate);
    revealControls();
  }, [playbackRate, revealControls]);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!container) return;

    if (document.fullscreenElement === container) {
      document.exitFullscreen().catch(() => {});
    } else if (container.requestFullscreen) {
      container.requestFullscreen().catch(() => {
        if (video?.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }
      });
    } else if (video?.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
    }
    revealControls();
  }, [revealControls]);

  const getScrubPosition = useCallback(
    (clientX: number) => {
      const bar = scrubberRef.current;
      if (!bar) return { time: 0, percent: 0 };
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0) return { time: 0, percent: 0 };
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
      return { time: ratio * safeDuration, percent: ratio * 100 };
    },
    [duration]
  );

  const seekToClientX = useCallback(
    (clientX: number) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const { time, percent } = getScrubPosition(clientX);
      video.currentTime = time;
      setCurrentTime(time);
      setHoverTime(time);
      setHoverPercent(percent);
    },
    [getScrubPosition]
  );

  const handleScrubberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    clearHideTimer();
    setControlsVisible(true);
    seekToClientX(e.clientX);
  };

  const handleScrubberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { time, percent } = getScrubPosition(e.clientX);
    setHoverTime(time);
    setHoverPercent(percent);
    if (isScrubbing) {
      seekToClientX(e.clientX);
    }
  };

  const handleScrubberPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsScrubbing(false);
    scheduleHideControls();
  };

  const handleContainerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const isInteractiveChild =
      target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'A';

    if (isInteractiveChild && (e.key === ' ' || e.key === 'Enter')) {
      return;
    }

    switch (e.key) {
      case ' ':
      case 'k':
      case 'K':
        e.preventDefault();
        togglePlay();
        break;
      case 'm':
      case 'M':
        e.preventDefault();
        toggleMute();
        break;
      case 'f':
      case 'F':
        e.preventDefault();
        toggleFullscreen();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        skipBy(-5);
        break;
      case 'ArrowRight':
        e.preventDefault();
        skipBy(5);
        break;
      case 'ArrowUp':
        e.preventDefault();
        handleVolumeChange((isMuted ? 0 : volume) + 0.1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        handleVolumeChange((isMuted ? 0 : volume) - 0.1);
        break;
      default:
        break;
    }
  };

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPercent = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const bufferedPercent = safeDuration > 0 ? Math.min(100, (bufferedEnd / safeDuration) * 100) : 0;
  const effectiveVolume = isMuted ? 0 : volume;
  const showChrome = controlsVisible || !isPlaying || isEnded || isScrubbing;

  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={revealControls}
      onMouseLeave={() => {
        if (isPlaying && !isScrubbing) {
          clearHideTimer();
          setControlsVisible(false);
        }
      }}
      onTouchStart={revealControls}
      onKeyDown={handleContainerKeyDown}
      className={`relative aspect-video bg-[#0D0D0D] overflow-hidden select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD600] ${className}`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        autoPlay={autoPlay}
        preload={preload}
        playsInline
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        onDurationChange={(e) => {
          const v = e.currentTarget;
          if (Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onProgress={(e) => {
          const v = e.currentTarget;
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setIsEnded(false);
          setIsBuffering(false);
          window.dispatchEvent(new CustomEvent('desola:video-play', { detail: { id: playerId } }));
          scheduleHideControls();
        }}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          clearHideTimer();
          setControlsVisible(true);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsEnded(true);
          setIsBuffering(false);
          clearHideTimer();
          setControlsVisible(true);
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
          scheduleHideControls();
        }}
        onCanPlay={() => setIsBuffering(false)}
        className="w-full h-full object-contain bg-black cursor-pointer"
      />

      {/* Top Overlay Slot (Title, Score, Expand/Minimize) */}
      {topOverlay && (
        <div
          className={`absolute inset-x-0 top-0 z-20 pointer-events-none transition-opacity duration-200 ${
            showChrome ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {topOverlay}
        </div>
      )}

      {/* Center Play / Replay / Buffering Indicator */}
      {isBuffering ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="bg-[#0D0D0D]/85 border-2 border-[#FFD600] rounded-xl p-3 shadow-[3px_3px_0px_#0D0D0D]">
            <Loader2 className="w-6 h-6 animate-spin text-[#FFD600]" />
          </div>
        </div>
      ) : (
        !isPlaying && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label={isEnded ? 'Assistir novamente' : 'Reproduzir vídeo'}
              className="pointer-events-auto w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-[#FFD600] hover:bg-yellow-300 text-[#0D0D0D] border-[3px] border-[#0D0D0D] shadow-[4px_4px_0px_#0D0D0D] flex items-center justify-center transition-transform duration-150 hover:scale-105 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0px_#0D0D0D]"
            >
              {isEnded ? (
                <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />
              ) : (
                <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
              )}
            </button>
          </div>
        )
      )}

      {/* Custom De Sola Bottom Control Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#0D0D0D]/95 via-[#0D0D0D]/85 to-transparent pt-6 pb-2 px-2.5 sm:px-3 transition-opacity duration-200 ${
          showChrome ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Timeline Scrubber (Slide de Posição) */}
        <div
          ref={scrubberRef}
          role="slider"
          aria-label="Posição do vídeo"
          aria-valuemin={0}
          aria-valuemax={Math.round(safeDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onPointerDown={handleScrubberPointerDown}
          onPointerMove={handleScrubberPointerMove}
          onPointerUp={handleScrubberPointerUp}
          onPointerLeave={() => {
            if (!isScrubbing) setHoverTime(null);
          }}
          className="group/scrub relative py-1.5 cursor-pointer touch-none"
        >
          {/* Hover / Scrubbing Time Tooltip */}
          {hoverTime !== null && safeDuration > 0 && (
            <div
              className="absolute -top-6 -translate-x-1/2 pointer-events-none bg-[#FFD600] text-[#0D0D0D] font-anton text-[10px] leading-none px-1.5 py-0.5 rounded border border-[#0D0D0D] shadow-[1.5px_1.5px_0px_#0D0D0D]"
              style={{ left: `clamp(22px, ${hoverPercent}%, calc(100% - 22px))` }}
            >
              {formatTime(hoverTime)}
            </div>
          )}

          {/* Track */}
          <div className="relative h-2 group-hover/scrub:h-2.5 transition-all rounded-full bg-white/25 border border-[#0D0D0D] overflow-hidden">
            {/* Buffered */}
            <div
              className="absolute inset-y-0 left-0 bg-white/40 transition-all duration-150"
              style={{ width: `${bufferedPercent}%` }}
            />
            {/* Played */}
            <div
              className="absolute inset-y-0 left-0 bg-[#FFD600]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Thumb Knob */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-[3px] bg-[#FFD600] border-2 border-[#0D0D0D] shadow-[1.5px_1.5px_0px_#0D0D0D] pointer-events-none transition-transform duration-100 ${
              isScrubbing ? 'scale-125' : 'scale-95 group-hover/scrub:scale-110'
            }`}
            style={{ left: `${progressPercent}%` }}
          />
        </div>

        {/* Action Controls Row */}
        <div className="flex items-center justify-between gap-1.5 mt-1">
          {/* Left: Play/Pause, Skip, Time */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pausar' : isEnded ? 'Repetir' : 'Reproduzir'}
              title={isPlaying ? 'Pausar (Espaço ou K)' : 'Reproduzir (Espaço ou K)'}
              className="bg-[#FFD600] hover:bg-yellow-300 text-[#0D0D0D] border-[1.5px] border-[#0D0D0D] shadow-[1.5px_1.5px_0px_#0D0D0D] rounded-md p-1.5 active:scale-95 transition-all shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : isEnded ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
            </button>

            {(!compactControls || isFullscreen) && (
              <>
                <button
                  type="button"
                  onClick={() => skipBy(-5)}
                  aria-label="Voltar 5 segundos"
                  title="Voltar 5s (←)"
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-white/10 hover:bg-[#FFD600] text-white hover:text-[#0D0D0D] border border-white/20 hover:border-[#0D0D0D] text-[10px] font-bold transition-colors shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>5s</span>
                </button>
                <button
                  type="button"
                  onClick={() => skipBy(5)}
                  aria-label="Avançar 5 segundos"
                  title="Avançar 5s (→)"
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded bg-white/10 hover:bg-[#FFD600] text-white hover:text-[#0D0D0D] border border-white/20 hover:border-[#0D0D0D] text-[10px] font-bold transition-colors shrink-0"
                >
                  <span>5s</span>
                  <RotateCw className="w-3 h-3" />
                </button>
              </>
            )}

            <div className="font-anton tracking-wide text-xs tabular-nums pl-0.5 whitespace-nowrap">
              <span className="text-[#FFD600]">{formatTime(currentTime)}</span>
              <span className="text-white/50 mx-0.5">/</span>
              <span className="text-white/85">{formatTime(safeDuration)}</span>
            </div>
          </div>

          {/* Right: Volume, Speed, Fullscreen */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1 bg-white/10 border border-white/20 rounded-md px-1.5 py-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted || volume === 0 ? 'Ativar som' : 'Silenciar'}
                title={isMuted || volume === 0 ? 'Ativar som (M)' : 'Silenciar (M)'}
                className="text-white hover:text-[#FFD600] transition-colors shrink-0"
              >
                <VolumeIcon className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={effectiveVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                title={`Volume: ${Math.round(effectiveVolume * 100)}%`}
                className="desola-range w-11 sm:w-16"
                style={{
                  background: `linear-gradient(to right, #FFD600 ${effectiveVolume * 100}%, rgba(255,255,255,0.28) ${effectiveVolume * 100}%)`,
                }}
              />
            </div>

            <button
              type="button"
              onClick={cyclePlaybackRate}
              aria-label={`Velocidade de reprodução: ${playbackRate}x`}
              title="Alterar velocidade de reprodução"
              className={`text-[10px] font-display px-1.5 py-1 rounded border transition-colors shrink-0 ${
                playbackRate !== 1
                  ? 'bg-[#FFD600] text-[#0D0D0D] border-[#0D0D0D]'
                  : 'bg-white/10 text-white border-white/25 hover:border-[#FFD600] hover:text-[#FFD600]'
              }`}
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              title={isFullscreen ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}
              className="p-1 rounded bg-white/10 hover:bg-[#FFD600] text-white hover:text-[#0D0D0D] border border-white/20 hover:border-[#0D0D0D] transition-colors shrink-0"
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5" />
              ) : (
                <Maximize className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
