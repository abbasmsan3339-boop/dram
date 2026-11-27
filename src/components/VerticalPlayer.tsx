import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Heart,
  ListVideo,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TouchEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DramaSeries, Episode } from '../types/drama';
import { sanitizeVideoUrl } from '../utils/urlSafety';

interface VerticalPlayerProps {
  series: DramaSeries;
  episode: Episode;
  initialTimeSec?: number;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLiked: boolean;
  likeCount: number;
  isSaved: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onRequestAuth: () => void;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onPrevEpisode: () => void;
  onNextEpisode: () => void;
  onOpenEpisodeDrawer?: () => void;
  onProgressUpdate: (episodeNumber: number, currentSec: number, completed: boolean) => void;
}

function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export function VerticalPlayer({
  series,
  episode,
  initialTimeSec = 0,
  isAuthenticated,
  isAdmin,
  isLiked,
  likeCount,
  isSaved,
  hasPrev,
  hasNext,
  onRequestAuth,
  onToggleLike,
  onToggleSave,
  onPrevEpisode,
  onNextEpisode,
  onOpenEpisodeDrawer,
  onProgressUpdate,
}: VerticalPlayerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const imgLoadedRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);

  const isEpisodeBlocked = Boolean(episode.isLocked) && !isAuthenticated && !isAdmin;
  const safeVideoUrl = useMemo(() => sanitizeVideoUrl(episode.videoUrl), [episode.videoUrl]);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoDuration, setVideoDuration] = useState<number>(episode.durationSec);

  const useRealVideo = !isEpisodeBlocked && Boolean(safeVideoUrl) && !videoFailed;
  const effectiveDuration = useRealVideo && videoDuration > 0 ? videoDuration : episode.durationSec;

  const [isPlaying, setIsPlaying] = useState(!isEpisodeBlocked);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState<number>(
    initialTimeSec < episode.durationSec - 1 ? initialTimeSec : 0
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tapFeedback, setTapFeedback] = useState<'play' | 'pause' | null>(null);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState<number | null>(null);

  const currentTimeRef = useRef(currentTime);
  const isPlayingRef = useRef(isPlaying);
  const playbackRateRef = useRef(playbackRate);
  const lastReportedSecRef = useRef(-1);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);

  // Reset player state cleanly when switching episodes or auth unlocks
  useEffect(() => {
    setVideoFailed(false);
    setVideoDuration(episode.durationSec);
    const startSec =
      initialTimeSec > 0 && initialTimeSec < episode.durationSec - 2 ? initialTimeSec : 0;
    currentTimeRef.current = startSec;
    setCurrentTime(startSec);
    setIsPlaying(!isEpisodeBlocked);
    setAutoAdvanceSec(null);
    lastReportedSecRef.current = -1;
  }, [episode.id, episode.durationSec, episode.videoUrl, initialTimeSec, isEpisodeBlocked]);

  // Sync HTML5 <video> element playback and audio state when active
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !useRealVideo) return;

    vid.muted = isMuted;
    vid.volume = isMuted ? 0 : 1;
    vid.playbackRate = playbackRate;

    if (isPlaying) {
      void vid.play().catch(() => {
        // Browser blocked unmuted autoplay without user gesture; fallback to muted autoplay
        vid.muted = true;
        vid.volume = 0;
        setIsMuted(true);
        void vid.play().catch(() => {});
      });
    } else {
      vid.pause();
    }
  }, [isPlaying, isMuted, playbackRate, useRealVideo, safeVideoUrl]);

  // Load poster image for canvas cinema rendering
  useEffect(() => {
    imgLoadedRef.current = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => {
      imgRef.current = image;
      imgLoadedRef.current = true;
    };
    image.onerror = () => {
      imgRef.current = null;
      imgLoadedRef.current = false;
    };
    image.src = series.posterUrl;
  }, [series.posterUrl]);

  const ensureAudioContext = useCallback(() => {
    if (useRealVideo) return null;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);

      const freqs = [110, 164.81, 220];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const oscGain = ctx.createGain();
        oscGain.gain.value = idx === 0 ? 0.08 : 0.03;
        osc.connect(filter);
        filter.connect(oscGain);
        oscGain.connect(masterGain);
        osc.start();
      });

      audioCtxRef.current = ctx;
      gainNodeRef.current = masterGain;
    }
    return audioCtxRef.current;
  }, [useRealVideo]);

  // Optional ambient Web Audio score (only when using synthesized canvas reel)
  useEffect(() => {
    if (useRealVideo || isMuted || !isPlaying) {
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.1);
      }
      return;
    }

    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (gainNodeRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(0.35, ctx.currentTime, 0.15);
      }
    } catch {
      // Audio playback blocked or unavailable in browser environment
    }
  }, [ensureAudioContext, isMuted, isPlaying, useRealVideo]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Pre-build particles per atmosphere
  const particles = useMemo<Particle[]>(() => {
    const count = episode.atmosphere === 'rain' ? 70 : 32;
    return Array.from({ length: count }, (_, i) => ({
      x: (i * 73) % 540,
      y: (i * 137) % 960,
      vx: episode.atmosphere === 'rain' ? -1.4 : ((i % 5) - 2) * 0.25,
      vy: episode.atmosphere === 'rain' ? 9 + (i % 5) * 1.8 : 0.4 + (i % 4) * 0.25,
      size: episode.atmosphere === 'rain' ? 1.5 : 2 + (i % 4) * 1.6,
      alpha: 0.14 + (i % 7) * 0.05,
    }));
  }, [episode.atmosphere]);

  // Main 9:16 cinema canvas + playback clock loop (paused when real <video> is active)
  useEffect(() => {
    if (useRealVideo) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTimestamp = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      if (isPlayingRef.current) {
        const nextSec = currentTimeRef.current + dt * playbackRateRef.current;
        if (nextSec >= episode.durationSec) {
          currentTimeRef.current = episode.durationSec;
          setCurrentTime(episode.durationSec);
          setIsPlaying(false);
          isPlayingRef.current = false;
          onProgressUpdate(episode.number, episode.durationSec, true);
          if (hasNext) {
            setAutoAdvanceSec(3);
          }
        } else {
          currentTimeRef.current = nextSec;
          setCurrentTime(nextSec);
          const wholeSec = Math.floor(nextSec);
          if (wholeSec !== lastReportedSecRef.current && wholeSec % 2 === 0) {
            lastReportedSecRef.current = wholeSec;
            onProgressUpdate(episode.number, wholeSec, false);
          }
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      const t = currentTimeRef.current;
      const progress = Math.min(1, t / Math.max(1, episode.durationSec));

      ctx.fillStyle = episode.tintHex || '#09090B';
      ctx.fillRect(0, 0, w, h);

      const beatIndex = Math.floor(progress * 4);
      const beatLocal = (progress * 4) % 1;

      if (imgLoadedRef.current && imgRef.current) {
        const img = imgRef.current;
        const imgRatio = img.width / img.height;
        const canvasRatio = w / h;

        let baseDrawW = w;
        let baseDrawH = h;
        if (imgRatio > canvasRatio) {
          baseDrawH = h;
          baseDrawW = h * imgRatio;
        } else {
          baseDrawW = w;
          baseDrawH = w / imgRatio;
        }

        let zoom = 1.06;
        let offsetX = 0;
        let offsetY = 0;

        if (beatIndex === 0) {
          zoom = 1.04 + beatLocal * 0.12;
          offsetY = (1 - beatLocal) * 18;
        } else if (beatIndex === 1) {
          zoom = 1.18 + beatLocal * 0.08;
          offsetX = -24 + beatLocal * 48;
          offsetY = -28;
        } else if (beatIndex === 2) {
          zoom = 1.24 - beatLocal * 0.1;
          offsetX = 22 - beatLocal * 44;
          offsetY = -12 + beatLocal * 24;
        } else {
          zoom = 1.12 + beatLocal * 0.18;
          offsetY = -36 * beatLocal;
        }

        const drawW = baseDrawW * zoom;
        const drawH = baseDrawH * zoom;
        const dx = (w - drawW) / 2 + offsetX;
        const dy = (h - drawH) / 2 + offsetY;

        ctx.save();
        ctx.drawImage(img, dx, dy, drawW, drawH);
        ctx.restore();
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#18181B');
        grad.addColorStop(0.5, episode.tintHex || '#1E1B4B');
        grad.addColorStop(1, '#09090B');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      const atmosGrad = ctx.createRadialGradient(
        w * (0.35 + Math.sin(t * 0.4) * 0.15),
        h * 0.3,
        30,
        w * 0.5,
        h * 0.45,
        h * 0.65
      );
      if (episode.atmosphere === 'golden') {
        atmosGrad.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
        atmosGrad.addColorStop(1, 'rgba(9, 9, 11, 0.45)');
      } else if (episode.atmosphere === 'rain') {
        atmosGrad.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
        atmosGrad.addColorStop(1, 'rgba(9, 9, 11, 0.52)');
      } else if (episode.atmosphere === 'noir') {
        atmosGrad.addColorStop(0, 'rgba(217, 119, 6, 0.14)');
        atmosGrad.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
      } else {
        atmosGrad.addColorStop(0, 'rgba(225, 29, 72, 0.12)');
        atmosGrad.addColorStop(1, 'rgba(9, 9, 11, 0.5)');
      }
      ctx.fillStyle = atmosGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (isPlayingRef.current) {
          p.x = (p.x + p.vx * playbackRateRef.current + w) % w;
          p.y = (p.y + p.vy * playbackRateRef.current + h) % h;
        }
        if (episode.atmosphere === 'rain') {
          ctx.strokeStyle = `rgba(210, 230, 255, ${p.alpha})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.8, p.y + 16);
          ctx.stroke();
        } else {
          ctx.fillStyle =
            episode.atmosphere === 'golden'
              ? `rgba(253, 224, 171, ${p.alpha})`
              : `rgba(255, 255, 255, ${p.alpha * 0.7})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      const topScrim = ctx.createLinearGradient(0, 0, 0, 170);
      topScrim.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
      topScrim.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, w, 170);

      const bottomScrim = ctx.createLinearGradient(0, h - 320, 0, h);
      bottomScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bottomScrim.addColorStop(0.55, 'rgba(0, 0, 0, 0.58)');
      bottomScrim.addColorStop(1, 'rgba(0, 0, 0, 0.92)');
      ctx.fillStyle = bottomScrim;
      ctx.fillRect(0, h - 320, w, 320);

      const flashDist = Math.min(beatLocal, 1 - beatLocal);
      if (flashDist < 0.035 && progress > 0.02 && progress < 0.98) {
        const flashAlpha = (1 - flashDist / 0.035) * 0.25;
        ctx.fillStyle = `rgba(0, 0, 0, ${flashAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [episode, hasNext, onProgressUpdate, particles, useRealVideo]);

  // Auto-advance countdown timer at end of episode
  useEffect(() => {
    if (autoAdvanceSec === null) return;
    if (autoAdvanceSec <= 0) {
      setAutoAdvanceSec(null);
      onNextEpisode();
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoAdvanceSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoAdvanceSec, onNextEpisode]);

  const togglePlay = useCallback(() => {
    if (isEpisodeBlocked) return;
    setAutoAdvanceSec(null);
    setIsPlaying((prev) => {
      const next = !prev;
      if (currentTimeRef.current >= effectiveDuration - 0.3 && next) {
        currentTimeRef.current = 0;
        setCurrentTime(0);
        if (videoRef.current && useRealVideo) {
          videoRef.current.currentTime = 0;
        }
      }
      if (next && !useRealVideo && !isMuted) {
        const ctx = ensureAudioContext();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume();
        }
      }
      setTapFeedback(next ? 'play' : 'pause');
      window.setTimeout(() => setTapFeedback(null), 550);
      return next;
    });
  }, [effectiveDuration, ensureAudioContext, isEpisodeBlocked, isMuted, useRealVideo]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prevMuted) => {
      const nextMuted = !prevMuted;
      if (!nextMuted) {
        if (!useRealVideo) {
          const ctx = ensureAudioContext();
          if (ctx && ctx.state === 'suspended') {
            void ctx.resume();
          }
        } else if (videoRef.current) {
          videoRef.current.muted = false;
          videoRef.current.volume = 1;
          void videoRef.current.play().catch(() => {});
        }
      } else if (videoRef.current) {
        videoRef.current.muted = true;
        videoRef.current.volume = 0;
      }
      return nextMuted;
    });
  }, [ensureAudioContext, useRealVideo]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (deltaY > 60 && hasNext) {
      onNextEpisode();
    } else if (deltaY < -60 && hasPrev) {
      onPrevEpisode();
    }
  };

  const handleSeek = (value: number) => {
    setAutoAdvanceSec(null);
    currentTimeRef.current = value;
    setCurrentTime(value);
    if (videoRef.current && useRealVideo) {
      videoRef.current.currentTime = value;
    }
    onProgressUpdate(episode.number, Math.floor(value), false);
  };

  const cycleSpeed = () => {
    const speeds = [1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    setPlaybackRate(speeds[nextIdx]);
  };

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowUp' && hasPrev) {
        e.preventDefault();
        onPrevEpisode();
      } else if (e.code === 'ArrowDown' && hasNext) {
        e.preventDefault();
        onNextEpisode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasNext, hasPrev, onNextEpisode, onPrevEpisode, togglePlay]);

  const activeSubtitle = useMemo(() => {
    return (
      episode.subtitles.find(
        (line) => currentTime >= line.startSec && currentTime < line.endSec
      ) ?? episode.subtitles[episode.subtitles.length - 1]
    );
  }, [currentTime, episode.subtitles]);

  const progressPercent = Math.min(
    100,
    Math.max(0, (currentTime / Math.max(1, effectiveDuration)) * 100)
  );

  return (
    <div
      ref={stageRef}
      className="relative flex h-full w-full flex-col items-center justify-center bg-black"
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative aspect-[9/16] h-full max-h-full w-full max-w-[430px] overflow-hidden bg-zinc-950 shadow-2xl md:rounded-2xl md:border md:border-white/10"
      >
        {isEpisodeBlocked ? (
          <div className="relative flex h-full w-full flex-col items-center justify-center p-6 text-center">
            <img
              src={series.posterUrl}
              alt={series.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-25 blur-md"
            />
            <div className="relative z-10 flex max-w-xs flex-col items-center rounded-2xl border border-white/15 bg-zinc-950/90 p-6 backdrop-blur-md">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-bold text-white">
                الحلقة {episode.number} مقفلة للأعضاء
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                سجّل دخولك بحساب Google أو بريدك الإلكتروني لفتح الحلقة ومتابعة المشاهدة مجاناً.
              </p>
              <button
                type="button"
                onClick={onRequestAuth}
                className="mt-5 min-h-[42px] w-full rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                تسجيل الدخول للمشاهدة
              </button>
            </div>
          </div>
        ) : useRealVideo && safeVideoUrl ? (
          <>
            <video
              ref={videoRef}
              key={safeVideoUrl}
              src={safeVideoUrl}
              poster={series.posterUrl}
              playsInline
              muted={isMuted}
              onClick={togglePlay}
              onVolumeChange={(e) => {
                setIsMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
              }}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  setVideoDuration(Math.round(dur));
                }
                if (initialTimeSec > 0 && initialTimeSec < dur - 2) {
                  e.currentTarget.currentTime = initialTimeSec;
                }
              }}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                currentTimeRef.current = t;
                setCurrentTime(t);
                const wholeSec = Math.floor(t);
                if (wholeSec !== lastReportedSecRef.current && wholeSec % 2 === 0) {
                  lastReportedSecRef.current = wholeSec;
                  onProgressUpdate(episode.number, wholeSec, false);
                }
              }}
              onEnded={() => {
                setIsPlaying(false);
                onProgressUpdate(episode.number, effectiveDuration, true);
                if (hasNext) {
                  setAutoAdvanceSec(3);
                }
              }}
              onError={() => setVideoFailed(true)}
              className="h-full w-full cursor-pointer object-cover"
              aria-label={`مشغل الفيديو العمودي: ${series.title} - الحلقة ${episode.number}`}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
          </>
        ) : (
          <canvas
            ref={canvasRef}
            width={540}
            height={960}
            onClick={togglePlay}
            className="h-full w-full cursor-pointer object-cover"
            aria-label={`مشغل الفيديو العمودي: ${series.title} - الحلقة ${episode.number}`}
          />
        )}

        {/* Top overlay info inside player */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-4 pt-14 md:pt-4">
          <div className="max-w-[78%]">
            <p className="text-xs font-medium text-zinc-300">
              الحلقة <span className="tabular-nums">{episode.number}</span> من{' '}
              <span className="tabular-nums">{series.episodes.length}</span>
            </p>
            <h3 className="font-display truncate text-base font-bold text-white">
              {episode.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-zinc-100 backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Center tap feedback indicator */}
        {!isEpisodeBlocked && ((!isPlaying && autoAdvanceSec === null) || tapFeedback) ? (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="absolute inset-0 z-10 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition-transform duration-150 hover:scale-105"
          >
            {isPlaying && tapFeedback === 'play' ? (
              <Play className="h-7 w-7 fill-current translate-x-0.5" aria-hidden="true" />
            ) : !isPlaying ? (
              <Play className="h-7 w-7 fill-current translate-x-0.5" aria-hidden="true" />
            ) : (
              <Pause className="h-7 w-7 fill-current" aria-hidden="true" />
            )}
          </button>
        ) : null}

        {/* Auto-advance overlay at episode end */}
        {autoAdvanceSec !== null && hasNext && (
          <div className="absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 rounded-2xl border border-white/15 bg-zinc-950/90 p-5 text-center backdrop-blur-md">
            <p className="text-xs text-zinc-400">انتهت الحلقة {episode.number}</p>
            <p className="font-display mt-1 text-base font-bold text-white">
              تشغيل الحلقة {episode.number + 1} خلال{' '}
              <span className="tabular-nums text-rose-400">{autoAdvanceSec}</span> ثوانٍ
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setAutoAdvanceSec(null);
                  onNextEpisode();
                }}
                className="min-h-[40px] rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                تشغيل التالية الآن
              </button>
              <button
                type="button"
                onClick={() => setAutoAdvanceSec(null)}
                className="min-h-[40px] rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10"
              >
                البقاء هنا
              </button>
            </div>
          </div>
        )}

        {/* Vertical Side Action Rail */}
        <div className="absolute bottom-36 left-3 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onPrevEpisode}
            disabled={!hasPrev}
            aria-label="الحلقة السابقة"
            title="الحلقة السابقة"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <ChevronUp className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onNextEpisode}
            disabled={!hasNext}
            aria-label="الحلقة التالية"
            title="الحلقة التالية"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="h-px w-6 bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'إلغاء الإعجاب' : 'إعجاب'}
            className="flex flex-col items-center gap-1 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg p-1"
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${
                isLiked ? 'bg-rose-600 text-white' : 'bg-black/55 text-white hover:bg-black/80'
              }`}
            >
              <Heart className={`h-5 w-5 ${isLiked ? 'fill-current' : ''}`} aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium tabular-nums text-zinc-200">{likeCount}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSave}
            aria-label={isSaved ? 'إزالة من قائمتي' : 'حفظ في قائمتي'}
            className="flex flex-col items-center gap-1 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg p-1"
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${
                isSaved ? 'bg-amber-500 text-zinc-950' : 'bg-black/55 text-white hover:bg-black/80'
              }`}
            >
              <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-zinc-200">
              {isSaved ? 'محفوظ' : 'حفظ'}
            </span>
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            {isMuted ? (
              <VolumeX className="h-5 w-5 text-zinc-300" aria-hidden="true" />
            ) : (
              <Volume2 className="h-5 w-5 text-rose-400" aria-hidden="true" />
            )}
          </button>

          {/* Playback Speed */}
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`سرعة التشغيل ${playbackRate}x`}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-xs font-bold tabular-nums text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            {playbackRate}x
          </button>
        </div>

        {/* Bottom Dialogue Subtitles + Scrubber + Episode Navigation Dock */}
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 px-4 pb-4 pt-10">
          {activeSubtitle && (
            <div className="pointer-events-none pl-14">
              <div className="rounded-xl bg-black/65 px-3.5 py-2.5 backdrop-blur-sm border border-white/10">
                <p className="text-[11px] font-semibold text-rose-400">{activeSubtitle.speaker}</p>
                <p className="mt-0.5 text-sm leading-relaxed font-medium text-white">
                  {activeSubtitle.text}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current translate-x-0.5" aria-hidden="true" />
              )}
            </button>

            <div className="relative flex flex-1 items-center">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full bg-rose-500 transition-[width] duration-100"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={effectiveDuration}
                step={0.5}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="تقديم أو ترجيع الحلقة"
                className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
              />
            </div>

            <span className="shrink-0 text-xs font-medium tabular-nums text-zinc-300">
              {formatTime(currentTime)} / {formatTime(effectiveDuration)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={onPrevEpisode}
              disabled={!hasPrev}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
              <span>الحلقة السابقة</span>
            </button>

            {onOpenEpisodeDrawer && (
              <button
                type="button"
                onClick={onOpenEpisodeDrawer}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <ListVideo className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <span className="tabular-nums">الحلقات ({series.episodes.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNextEpisode}
              disabled={!hasNext}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <span>الحلقة التالية</span>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
