import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Play,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { subscribeSeriesEpisodes } from '../services/dramaService';
import { DramaSeries, Episode } from '../types/drama';
import { PosterImage } from './PosterImage';
import { VerticalPlayer } from './VerticalPlayer';

interface TheaterViewProps {
  series: DramaSeries;
  isFirestoreCatalog: boolean;
  episodeNumber: number;
  initialTimeSec?: number;
  watchedEpisodes: number[];
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLiked: boolean;
  likeCount: number;
  isSaved: boolean;
  onRequestAuth: () => void;
  onSelectEpisode: (episodeNumber: number) => void;
  onToggleLike: () => void;
  onToggleSave: () => void;
  onProgressUpdate: (
    episodeNumber: number,
    episodeTitle: string,
    currentSec: number,
    completed: boolean
  ) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TheaterView({
  series,
  isFirestoreCatalog,
  episodeNumber,
  initialTimeSec = 0,
  watchedEpisodes,
  isAuthenticated,
  isAdmin,
  isLiked,
  likeCount,
  isSaved,
  onRequestAuth,
  onSelectEpisode,
  onToggleLike,
  onToggleSave,
  onProgressUpdate,
  onClose,
}: TheaterViewProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [liveEpisodes, setLiveEpisodes] = useState<Episode[]>(series.episodes);

  useEffect(() => {
    setLiveEpisodes(series.episodes);
    if (!isFirestoreCatalog) return;
    const unsubscribe = subscribeSeriesEpisodes(series.id, series.title, (eps) => {
      setLiveEpisodes(eps);
    });
    return () => unsubscribe();
  }, [isFirestoreCatalog, series.episodes, series.id, series.title]);

  const episodes = liveEpisodes;
  const currentIndex = Math.max(
    0,
    episodes.findIndex((ep) => ep.number === episodeNumber)
  );
  const currentEpisode = episodes[currentIndex] ?? episodes[0];
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < episodes.length - 1;

  const handlePrev = () => {
    if (hasPrev) {
      onSelectEpisode(episodes[currentIndex - 1].number);
    }
  };

  const handleNext = () => {
    if (hasNext) {
      onSelectEpisode(episodes[currentIndex + 1].number);
    }
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileDrawerOpen) {
          setMobileDrawerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileDrawerOpen, onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const enrichedSeries: DramaSeries = { ...series, episodes };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`مشاهدة ${series.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#09090B]"
    >
      {/* Top Theater Header (Desktop) & Overlay Back Trigger (Mobile) */}
      <div className="absolute inset-x-0 top-0 z-30 flex h-14 items-center justify-between px-4 md:static md:border-b md:border-white/10 md:bg-[#09090B] md:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-black/55 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/80 md:rounded-lg md:bg-white/5 md:hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>العودة للمسلسلات</span>
        </button>

        <div className="hidden md:flex items-center gap-3 text-sm">
          <span className="font-display font-bold text-white">{series.title}</span>
          {currentEpisode && (
            <>
              <span aria-hidden="true" className="text-zinc-600">
                ·
              </span>
              <span className="text-zinc-400">
                الحلقة <span className="tabular-nums text-white">{currentEpisode.number}</span> من{' '}
                <span className="tabular-nums">{episodes.length}</span>
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق المشغل"
          className="hidden md:inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main Theater Stage */}
      <div className="relative flex flex-1 overflow-hidden">
        <div className="mx-auto flex h-full w-full max-w-6xl flex-col lg:grid lg:grid-cols-[minmax(0,440px)_1fr] lg:gap-8 lg:px-8 lg:py-6">
          {/* Vertical 9:16 Video Player Column */}
          <div className="flex h-full w-full items-center justify-center overflow-hidden">
            {currentEpisode ? (
              <VerticalPlayer
                series={enrichedSeries}
                episode={currentEpisode}
                initialTimeSec={initialTimeSec}
                isAuthenticated={isAuthenticated}
                isAdmin={isAdmin}
                isLiked={isLiked}
                likeCount={likeCount}
                isSaved={isSaved}
                hasPrev={hasPrev}
                hasNext={hasNext}
                onRequestAuth={onRequestAuth}
                onToggleLike={onToggleLike}
                onToggleSave={onToggleSave}
                onPrevEpisode={handlePrev}
                onNextEpisode={handleNext}
                onOpenEpisodeDrawer={() => setMobileDrawerOpen(true)}
                onProgressUpdate={(epNum, sec, completed) =>
                  onProgressUpdate(epNum, currentEpisode.title, sec, completed)
                }
              />
            ) : (
              <div className="flex aspect-[9/16] h-full max-h-[680px] w-full max-w-[400px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#121216] p-8 text-center">
                <p className="font-display text-lg font-bold text-white">لا توجد حلقات بعد</p>
                <p className="mt-2 text-sm text-zinc-400">
                  لم تتم إضافة حلقات لهذا المسلسل حتى الآن.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 min-h-[42px] rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  العودة إلى المسلسلات
                </button>
              </div>
            )}
          </div>

          {/* Desktop Series Info & Episodes Selector Column */}
          <aside className="hidden lg:flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121216]">
            {/* Series Summary Header */}
            <div className="border-b border-white/10 p-6">
              <div className="flex items-start gap-4">
                <PosterImage
                  src={series.posterUrl}
                  alt={series.title}
                  title={series.title}
                  className="h-28 w-20 shrink-0 rounded-lg object-cover border border-white/10"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-bold text-white">{series.title}</h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span>{series.genreLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{episodes.length} حلقة</span>
                    <span aria-hidden="true">·</span>
                    <span>{series.viewsLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      {series.rating}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-300">{series.synopsis}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4 border-t border-white/10 pt-4 text-xs text-zinc-400">
                <div className="truncate">
                  <span>بطولة: {series.cast.join('، ')}</span>
                </div>
                <button
                  type="button"
                  onClick={onToggleSave}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                    isSaved
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'bg-white/5 text-zinc-200 border border-white/10 hover:bg-white/10'
                  }`}
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isSaved ? 'في المفضلة' : 'أضف للمفضلة'}</span>
                </button>
              </div>
            </div>

            {/* Quick Episode Navigation Strip */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-3.5">
              <h3 className="font-display text-base font-bold text-white">
                الحلقات (<span className="tabular-nums">{episodes.length}</span>)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={!hasPrev}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>السابقة</span>
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={!hasNext}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-rose-500 disabled:opacity-35 disabled:pointer-events-none"
                >
                  <span>التالية</span>
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Scrollable Episode List */}
            <div className="cinema-scroll flex-1 overflow-y-auto p-4">
              {/* Quick number tiles */}
              <div className="mb-4 grid grid-cols-6 gap-2">
                {episodes.map((ep) => {
                  const isCurrent = currentEpisode ? ep.number === currentEpisode.number : false;
                  const isWatched = watchedEpisodes.includes(ep.number);
                  const lockedForGuest = Boolean(ep.isLocked) && !isAuthenticated && !isAdmin;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => onSelectEpisode(ep.number)}
                      className={`relative flex h-10 items-center justify-center rounded-lg text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isCurrent
                          ? 'bg-rose-600 text-white'
                          : isWatched
                            ? 'border border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white'
                            : 'border border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                      }`}
                    >
                      <span>{ep.number}</span>
                      {lockedForGuest && (
                        <Lock className="absolute left-1 top-1 h-2.5 w-2.5 text-amber-400" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Detailed episode rows */}
              <div className="divide-y divide-white/5">
                {episodes.map((ep) => {
                  const isCurrent = currentEpisode ? ep.number === currentEpisode.number : false;
                  const isWatched = watchedEpisodes.includes(ep.number);
                  const lockedForGuest = Boolean(ep.isLocked) && !isAuthenticated && !isAdmin;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => onSelectEpisode(ep.number)}
                      className={`flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-right transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isCurrent ? 'bg-white/10' : 'hover:bg-white/5'
                      }`}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                          isCurrent
                            ? 'bg-rose-600 text-white'
                            : 'bg-zinc-900 text-zinc-300 border border-white/10'
                        }`}
                      >
                        {isCurrent ? (
                          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        ) : (
                          ep.number
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-sm font-semibold ${
                              isCurrent ? 'text-white' : 'text-zinc-200'
                            }`}
                          >
                            {ep.number}. {ep.title}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-zinc-400">
                            {lockedForGuest && (
                              <Lock className="h-3 w-3 text-amber-400" aria-label="مقفلة للأعضاء" />
                            )}
                            {formatDuration(ep.durationSec)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{ep.synopsis}</p>
                      </div>

                      {isWatched && !isCurrent && (
                        <Check
                          className="h-4 w-4 shrink-0 text-emerald-400"
                          aria-label="تمت المشاهدة"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>

        {/* Mobile Slide-Up Episodes Bottom Sheet */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm lg:hidden">
            <div
              className="fixed inset-0"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex max-h-[78vh] w-full flex-col rounded-t-3xl border-t border-white/15 bg-[#121216] pb-6">
              <div className="mx-auto my-3 h-1.5 w-10 rounded-full bg-zinc-700" aria-hidden="true" />
              <div className="flex items-center justify-between border-b border-white/10 px-5 pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-white">{series.title}</h3>
                  <p className="text-xs text-zinc-400">
                    {series.genreLabel} ·{' '}
                    <span className="tabular-nums">{episodes.length} حلقة</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="إغلاق قائمة الحلقات"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/5 text-zinc-300"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="cinema-scroll flex-1 overflow-y-auto px-5 pt-4">
                <div className="grid grid-cols-4 gap-2.5 pb-4">
                  {episodes.map((ep) => {
                    const isCurrent = currentEpisode ? ep.number === currentEpisode.number : false;
                    const isWatched = watchedEpisodes.includes(ep.number);
                    const lockedForGuest = Boolean(ep.isLocked) && !isAuthenticated && !isAdmin;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => {
                          onSelectEpisode(ep.number);
                          setMobileDrawerOpen(false);
                        }}
                        className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                          isCurrent
                            ? 'border-rose-500 bg-rose-600 text-white'
                            : isWatched
                              ? 'border-white/10 bg-white/5 text-zinc-400'
                              : 'border-white/10 bg-zinc-900 text-zinc-200'
                        }`}
                      >
                        {lockedForGuest && (
                          <Lock className="absolute left-1.5 top-1.5 h-2.5 w-2.5 text-amber-400" aria-hidden="true" />
                        )}
                        <span>ح {ep.number}</span>
                        <span className="text-[10px] font-normal opacity-80">
                          {formatDuration(ep.durationSec)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="divide-y divide-white/5 border-t border-white/10 pt-2">
                  {episodes.map((ep) => {
                    const isCurrent = currentEpisode ? ep.number === currentEpisode.number : false;
                    const lockedForGuest = Boolean(ep.isLocked) && !isAuthenticated && !isAdmin;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => {
                          onSelectEpisode(ep.number);
                          setMobileDrawerOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 py-3 text-right ${
                          isCurrent ? 'text-rose-400' : 'text-zinc-200'
                        }`}
                      >
                        <span className="truncate text-sm font-medium">
                          الحلقة {ep.number}: {ep.title}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-zinc-400">
                          {lockedForGuest && <Lock className="h-3 w-3 text-amber-400" aria-hidden="true" />}
                          {formatDuration(ep.durationSec)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
