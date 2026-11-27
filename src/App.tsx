import { User as FirebaseUser, onAuthStateChanged, signOut, updateProfile } from 'firebase/auth';
import { Bookmark, Flame, Home, Play, Search, Shield, Star, User, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { Header, NavSection } from './components/Header';
import { PosterImage } from './components/PosterImage';
import { ProfileView } from './components/ProfileView';
import { TheaterView } from './components/TheaterView';
import { ADMIN_EMAIL } from './config/firebaseConfig';
import { DRAMA_SERIES, GENRE_TABS } from './data/dramas';
import { auth } from './firebase';
import {
  ensureUserProfile,
  saveWatchHistory,
  seedInitialCatalogInFirestore,
  subscribeSeriesCatalog,
  subscribeUserFavorites,
  subscribeUserHistory,
  subscribeUserLikes,
  toggleUserFavorite,
  toggleUserLike,
  updateUserProfileName,
} from './services/dramaService';
import { DramaSeries, FavoriteItem, UserProfileData, WatchProgressMap } from './types/drama';

const BASE_LIKES: Record<string, number> = {
  'heir-of-the-shadow': 14820,
  'one-year-contract': 19450,
  'last-train-alexandria': 11240,
  'fortieth-floor': 8930,
  'lady-of-old-manor': 9640,
  'midnight-cipher': 13110,
};

type AppView = 'browse' | 'profile' | 'admin';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);

  const [firestoreSeries, setFirestoreSeries] = useState<DramaSeries[]>([]);
  const [isFirestoreEmpty, setIsFirestoreEmpty] = useState<boolean>(true);
  const autoSeededRef = useRef(false);

  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [watchProgress, setWatchProgress] = useState<WatchProgressMap>({});
  const [likedIds, setLikedIds] = useState<string[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentView, setCurrentView] = useState<AppView>('browse');
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [activePlayer, setActivePlayer] = useState<{
    seriesId: string;
    episodeNumber: number;
    initialTimeSec: number;
  } | null>(null);

  const isAdmin = Boolean(
    firebaseUser &&
      firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setFavorites([]);
        setWatchProgress({});
        setLikedIds([]);
        setCurrentView((prev) => (prev === 'browse' ? 'browse' : 'browse'));
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to shared Firestore series catalog
  useEffect(() => {
    const unsubscribe = subscribeSeriesCatalog((items, emptyFlag) => {
      setFirestoreSeries(items);
      setIsFirestoreEmpty(emptyFlag);
    });
    return () => unsubscribe();
  }, []);

  // Auto-seed starter catalog into Firestore when the verified admin logs in on an empty DB
  useEffect(() => {
    if (isAdmin && isFirestoreEmpty && firebaseUser && !autoSeededRef.current) {
      autoSeededRef.current = true;
      void seedInitialCatalogInFirestore(firebaseUser.uid);
    }
  }, [firebaseUser, isAdmin, isFirestoreEmpty]);

  // Attach user-specific Firestore listeners ONLY when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    let cancelled = false;
    void ensureUserProfile(firebaseUser).then((profile) => {
      if (!cancelled) {
        setUserProfile(profile);
      }
    });

    const unsubFavs = subscribeUserFavorites(firebaseUser.uid, setFavorites);
    const unsubHist = subscribeUserHistory(firebaseUser.uid, setWatchProgress);
    const unsubLikes = subscribeUserLikes(firebaseUser.uid, setLikedIds);

    return () => {
      cancelled = true;
      unsubFavs();
      unsubHist();
      unsubLikes();
    };
  }, [authReady, firebaseUser]);

  // Use live Firestore catalog when populated, or starter preview catalog until admin seeds
  const seriesList = useMemo(() => {
    return isFirestoreEmpty ? DRAMA_SERIES : firestoreSeries;
  }, [firestoreSeries, isFirestoreEmpty]);

  const savedIds = useMemo(() => favorites.map((f) => f.seriesId), [favorites]);

  const featuredSeries = seriesList[0] ?? null;

  const continueWatchingList = useMemo(() => {
    return Object.values(watchProgress)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((info) => {
        const series = seriesList.find((s) => s.id === info.seriesId);
        return series ? { series, info } : null;
      })
      .filter(
        (item): item is { series: DramaSeries; info: WatchProgressMap[string] } => item !== null
      );
  }, [seriesList, watchProgress]);

  const openSeries = useCallback(
    (series: DramaSeries, explicitEpisode?: number) => {
      const existing = watchProgress[series.id];
      const epNum = explicitEpisode ?? existing?.episodeNumber ?? (series.episodes[0]?.number ?? 1);
      const resumeSec =
        explicitEpisode !== undefined
          ? 0
          : existing?.episodeNumber === epNum
            ? existing.currentSec
            : 0;

      setActivePlayer({
        seriesId: series.id,
        episodeNumber: epNum,
        initialTimeSec: resumeSec,
      });
    },
    [watchProgress]
  );

  const handleToggleFavorite = useCallback(
    async (series: DramaSeries) => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      const currentlySaved = savedIds.includes(series.id);
      await toggleUserFavorite(firebaseUser.uid, series, currentlySaved);
    },
    [firebaseUser, savedIds]
  );

  const handleToggleLike = useCallback(
    async (seriesId: string) => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      const currentlyLiked = likedIds.includes(seriesId);
      await toggleUserLike(firebaseUser.uid, seriesId, currentlyLiked);
    },
    [firebaseUser, likedIds]
  );

  const handleProgressUpdate = useCallback(
    (
      series: DramaSeries,
      episodeNumber: number,
      episodeTitle: string,
      currentSec: number,
      completed: boolean
    ) => {
      if (!firebaseUser) return;
      const existing = watchProgress[series.id];
      const watchedSet = new Set(existing?.watchedEpisodes ?? []);
      if (completed) {
        watchedSet.add(episodeNumber);
      }
      void saveWatchHistory(
        firebaseUser.uid,
        series,
        episodeNumber,
        episodeTitle,
        completed ? 0 : currentSec,
        Array.from(watchedSet)
      );
    },
    [firebaseUser, watchProgress]
  );

  const handleUpdateDisplayName = useCallback(
    async (newName: string) => {
      if (!firebaseUser) return;
      await updateProfile(firebaseUser, { displayName: newName });
      await updateUserProfileName(firebaseUser.uid, newName, firebaseUser.photoURL || '');
      setUserProfile((prev) => (prev ? { ...prev, displayName: newName } : prev));
    },
    [firebaseUser]
  );

  const handleLogout = useCallback(async () => {
    await signOut(auth);
    setCurrentView('browse');
    setActiveNav('home');
  }, []);

  const handleNavSelect = (nav: NavSection) => {
    if (nav === 'admin') {
      if (isAdmin) {
        setCurrentView('admin');
      } else {
        setShowAuthModal(true);
      }
      return;
    }

    setCurrentView('browse');
    setActiveNav(nav);
    if (nav === 'home') {
      setSelectedGenre('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (nav === 'romance') {
      setSelectedGenre('romance');
    } else if (nav === 'mylist') {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      setSelectedGenre('mylist');
    } else if (nav === 'trending') {
      setSelectedGenre('all');
      const el = document.getElementById('trending-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    const catalogEl = document.getElementById('catalog-section');
    if (catalogEl) {
      catalogEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const filteredSeries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seriesList.filter((series) => {
      if (selectedGenre === 'mylist' && !savedIds.includes(series.id)) {
        return false;
      }
      if (
        selectedGenre !== 'all' &&
        selectedGenre !== 'mylist' &&
        series.genreKey !== selectedGenre
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          series.title,
          series.genreLabel,
          series.director,
          ...series.cast,
          series.synopsis,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [savedIds, searchQuery, selectedGenre, seriesList]);

  const activeSeriesObj = useMemo(() => {
    if (!activePlayer) return null;
    return seriesList.find((s) => s.id === activePlayer.seriesId) ?? null;
  }, [activePlayer, seriesList]);

  const isFeaturedSaved = featuredSeries ? savedIds.includes(featuredSeries.id) : false;

  const theaterOverlay =
    activeSeriesObj && activePlayer ? (
      <TheaterView
        series={activeSeriesObj}
        isFirestoreCatalog={!isFirestoreEmpty}
        episodeNumber={activePlayer.episodeNumber}
        initialTimeSec={activePlayer.initialTimeSec}
        watchedEpisodes={watchProgress[activeSeriesObj.id]?.watchedEpisodes ?? []}
        isAuthenticated={Boolean(firebaseUser)}
        isAdmin={isAdmin}
        isLiked={likedIds.includes(activeSeriesObj.id)}
        likeCount={
          (activeSeriesObj.likesCount ?? BASE_LIKES[activeSeriesObj.id] ?? 1000) +
          (likedIds.includes(activeSeriesObj.id) ? 1 : 0)
        }
        isSaved={savedIds.includes(activeSeriesObj.id)}
        onRequestAuth={() => setShowAuthModal(true)}
        onSelectEpisode={(epNum) =>
          setActivePlayer({
            seriesId: activeSeriesObj.id,
            episodeNumber: epNum,
            initialTimeSec: 0,
          })
        }
        onToggleLike={() => void handleToggleLike(activeSeriesObj.id)}
        onToggleSave={() => void handleToggleFavorite(activeSeriesObj)}
        onProgressUpdate={(epNum, epTitle, sec, completed) =>
          handleProgressUpdate(activeSeriesObj, epNum, epTitle, sec, completed)
        }
        onClose={() => setActivePlayer(null)}
      />
    ) : null;

  // Admin Dashboard View (Strictly restricted to verified admin email)
  if (currentView === 'admin' && isAdmin && firebaseUser) {
    return (
      <>
        <AdminDashboard
          adminUid={firebaseUser.uid}
          adminEmail={firebaseUser.email || ADMIN_EMAIL}
          seriesList={seriesList}
          isFirestoreEmpty={isFirestoreEmpty}
          onPreviewEpisode={(series, epNum) => openSeries(series, epNum)}
          onLogout={() => void handleLogout()}
          onBackToSite={() => {
            setCurrentView('browse');
            setActiveNav('home');
          }}
        />
        {theaterOverlay}
        {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      </>
    );
  }

  // User Profile View
  if (currentView === 'profile' && userProfile) {
    return (
      <>
        <ProfileView
          profile={userProfile}
          isAdmin={isAdmin}
          seriesList={seriesList}
          favorites={favorites}
          watchProgress={watchProgress}
          onUpdateDisplayName={handleUpdateDisplayName}
          onOpenSeries={(series, epNum) => openSeries(series, epNum)}
          onRemoveFavorite={(series) => void handleToggleFavorite(series)}
          onOpenAdmin={() => setCurrentView('admin')}
          onLogout={() => void handleLogout()}
          onBack={() => setCurrentView('browse')}
        />
        {theaterOverlay}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 pb-20 md:pb-0">
      <Header
        activeNav={activeNav}
        userProfile={userProfile}
        isAdmin={isAdmin}
        onSelectNav={handleNavSelect}
        onOpenAuth={() => setShowAuthModal(true)}
        onOpenProfile={() => setCurrentView('profile')}
      />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Split Hero Spotlight */}
        {featuredSeries && (
          <section className="py-8 md:py-12 border-b border-white/10">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="order-2 lg:order-1 lg:col-span-7">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
                  <span className="text-rose-400 font-semibold">اختيار اليوم</span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredSeries.genreLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {featuredSeries.episodeCount ?? featuredSeries.episodes.length} حلقات
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{featuredSeries.viewsLabel}</span>
                </div>

                <h1
                  className="font-display mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {featuredSeries.title}
                </h1>

                <p className="mt-4 max-w-2xl text-base leading-relaxed text-zinc-300">
                  {featuredSeries.synopsis}
                </p>

                <p className="mt-3 text-xs text-zinc-400">
                  إخراج: {featuredSeries.director} · بطولة: {featuredSeries.cast.join('، ')}
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openSeries(featuredSeries)}
                    className="inline-flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-xl bg-rose-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-500 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>
                      {watchProgress[featuredSeries.id]
                        ? `متابعة الحلقة ${watchProgress[featuredSeries.id].episodeNumber}`
                        : 'شاهد الحلقة الأولى'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFavorite(featuredSeries)}
                    className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border px-5 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                      isFeaturedSaved
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    <Bookmark
                      className={`h-4 w-4 ${isFeaturedSaved ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isFeaturedSaved ? 'في المفضلة' : 'أضف للمفضلة'}</span>
                  </button>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-5 flex justify-center lg:justify-end">
                <button
                  type="button"
                  onClick={() => openSeries(featuredSeries)}
                  className="group relative aspect-[3/4] w-64 sm:w-72 lg:w-80 overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-2xl text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <PosterImage
                    src={featuredSeries.posterUrl}
                    alt={`ملصق مسلسل ${featuredSeries.title}`}
                    title={featuredSeries.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
                    <div>
                      <p className="text-xs font-medium text-zinc-300">
                        تصوير عمودي <span className="tabular-nums">9:16</span>
                      </p>
                      <p className="font-display mt-0.5 text-lg font-bold text-white">
                        {featuredSeries.title}
                      </p>
                    </div>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white transition-transform duration-200 group-hover:scale-110">
                      <Play className="h-5 w-5 fill-current translate-x-0.5" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Continue Watching Shelf (From User's Firestore Watch History) */}
        {continueWatchingList.length > 0 && (
          <section className="py-8 border-b border-white/10">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">أكمل المشاهدة</h2>
              <span className="text-xs text-zinc-400 tabular-nums">
                {continueWatchingList.length} مسلسلات
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {continueWatchingList.map(({ series, info }) => {
                const pct = Math.min(100, Math.max(12, Math.round((info.currentSec / 45) * 100)));
                return (
                  <button
                    key={series.id}
                    type="button"
                    onClick={() => openSeries(series)}
                    className="group text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-xl"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
                      <PosterImage
                        src={series.posterUrl}
                        alt={series.title}
                        title={series.title}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-3">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-zinc-200">
                          <span className="tabular-nums">الحلقة {info.episodeNumber}</span>
                          <Play className="h-3.5 w-3.5 fill-current text-rose-400" aria-hidden="true" />
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                          <div className="h-full bg-rose-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                    <h3 className="font-display mt-2.5 truncate text-sm font-bold text-zinc-100 group-hover:text-white">
                      {series.title}
                    </h3>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Vertical Portrait Series Catalog */}
        <section id="catalog-section" className="py-10">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">مسلسلات قصيرة عمودية</h2>
              <p className="mt-1 text-sm text-zinc-400">
                اختر مسلسلاً لفتح الحلقات والمشغل العمودي
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن مسلسل أو ممثل..."
                aria-label="ابحث عن مسلسل أو ممثل"
                className="h-11 w-full rounded-xl border border-white/10 bg-[#141418] pr-10 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-1 focus:ring-rose-500/60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="cinema-scroll mt-6 flex items-center gap-2 overflow-x-auto pb-2">
            {GENRE_TABS.map((tab) => {
              const isSelected = selectedGenre === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSelectedGenre(tab.key)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                    isSelected
                      ? 'bg-white text-zinc-950'
                      : 'bg-[#141418] text-zinc-300 border border-white/10 hover:bg-zinc-800 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                if (!firebaseUser) {
                  setShowAuthModal(true);
                } else {
                  setSelectedGenre('mylist');
                }
              }}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                selectedGenre === 'mylist'
                  ? 'bg-rose-600 text-white'
                  : 'bg-[#141418] text-zinc-300 border border-white/10 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              المفضلة (<span className="tabular-nums">{savedIds.length}</span>)
            </button>
          </div>

          {filteredSeries.length > 0 ? (
            <div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6 lg:gap-x-5">
              {filteredSeries.map((series) => {
                const isSaved = savedIds.includes(series.id);
                const progress = watchProgress[series.id];
                const epTotal = series.episodeCount ?? series.episodes.length;
                return (
                  <article key={series.id} className="group flex flex-col">
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => openSeries(series)}
                        aria-label={`مشاهدة مسلسل ${series.title}`}
                        className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <PosterImage
                          src={series.posterUrl}
                          alt={`ملصق مسلسل ${series.title}`}
                          title={series.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-80 transition-opacity group-hover:opacity-95" />
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg">
                            <Play className="h-5 w-5 fill-current translate-x-0.5" aria-hidden="true" />
                          </span>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-3 pb-2.5 text-[11px] font-medium text-zinc-200">
                          <span className="tabular-nums">
                            {progress && epTotal > 0
                              ? `الحلقة ${progress.episodeNumber} / ${epTotal}`
                              : `${epTotal} حلقات`}
                          </span>
                          <span className="inline-flex items-center gap-1 text-amber-400 tabular-nums">
                            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                            {series.rating}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(series)}
                        aria-label={
                          isSaved ? `إزالة ${series.title} من المفضلة` : `حفظ ${series.title} في المفضلة`
                        }
                        className={`absolute left-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                          isSaved
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-black/55 text-white hover:bg-black/80'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => openSeries(series)}
                      className="mt-3 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-sm"
                    >
                      <h3 className="font-display truncate text-base font-bold text-white transition-colors group-hover:text-rose-400">
                        {series.title}
                      </h3>
                      <p className="mt-1 truncate text-xs text-zinc-400">
                        <span>{series.genreLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{series.viewsLabel}</span>
                      </p>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-white/10 bg-[#121216] p-12 text-center">
              <p className="font-display text-lg font-bold text-white">
                {selectedGenre === 'mylist'
                  ? 'قائمة المفضلة فارغة حالياً'
                  : 'لم يتم العثور على مسلسلات مطابقة'}
              </p>
              <p className="mt-2 text-sm text-zinc-400">
                {selectedGenre === 'mylist'
                  ? 'اضغط على أيقونة الحفظ في أي مسلسل لإضافته إلى حسابك.'
                  : 'جرّب البحث بكلمة أخرى أو تصفح جميع التصنيفات.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedGenre('all');
                  setSearchQuery('');
                }}
                className="mt-5 min-h-[42px] rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                عرض جميع المسلسلات
              </button>
            </div>
          )}
        </section>

        {/* Ranked Trending Shorts Section */}
        {seriesList.length > 0 && (
          <section id="trending-section" className="border-t border-white/10 py-10">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">الأكثر مشاهدة هذا الأسبوع</h2>
              <span className="text-xs text-zinc-400">تحديث أسبوعي</span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {seriesList.slice(0, 6).map((series, index) => (
                <button
                  key={series.id}
                  type="button"
                  onClick={() => openSeries(series)}
                  className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-[#121216] p-3.5 text-right transition-colors hover:border-white/20 hover:bg-[#17171C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <span className="font-display w-8 shrink-0 text-center text-2xl font-extrabold tabular-nums text-zinc-600 group-hover:text-rose-500">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <PosterImage
                    src={series.posterUrl}
                    alt={series.title}
                    title={series.title}
                    className="h-24 w-16 shrink-0 rounded-lg object-cover border border-white/10"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display truncate text-base font-bold text-white group-hover:text-rose-400">
                      {series.title}
                    </h3>
                    <p className="mt-1 truncate text-xs text-zinc-400">
                      {series.genreLabel} ·{' '}
                      <span className="tabular-nums">
                        {series.episodeCount ?? series.episodes.length} حلقات
                      </span>
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-300">
                      {series.synopsis}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Quiet Editorial Footer with discreet Admin link when authorized */}
      <footer className="border-t border-white/10 py-8 text-xs text-zinc-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <p>ومضة دراما · منصة المسلسلات القصيرة العمودية</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavSelect('home')}
              className="hover:text-zinc-300 transition-colors"
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => handleNavSelect('trending')}
              className="hover:text-zinc-300 transition-colors"
            >
              الأكثر مشاهدة
            </button>
            <button
              type="button"
              onClick={() => handleNavSelect('mylist')}
              className="hover:text-zinc-300 transition-colors"
            >
              المفضلة
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCurrentView('admin')}
                className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 transition-colors"
              >
                <Shield className="h-3 w-3" aria-hidden="true" />
                <span>لوحة الإدارة</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="شريط التنقل السفلي"
        className={`fixed bottom-0 left-0 right-0 z-40 grid h-14 items-center border-t border-white/10 bg-[#09090B]/95 backdrop-blur-md md:hidden ${
          isAdmin ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNavSelect('home')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeNav === 'home' && selectedGenre !== 'mylist' ? 'text-rose-400' : 'text-zinc-400'
          }`}
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavSelect('trending')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            activeNav === 'trending' ? 'text-rose-400' : 'text-zinc-400'
          }`}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
          <span>الرواج</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavSelect('mylist')}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            selectedGenre === 'mylist' ? 'text-rose-400' : 'text-zinc-400'
          }`}
        >
          <Bookmark className="h-5 w-5" aria-hidden="true" />
          <span>المفضلة</span>
        </button>

        <button
          type="button"
          onClick={() => (firebaseUser ? setCurrentView('profile') : setShowAuthModal(true))}
          className="flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-400"
        >
          <User className="h-5 w-5" aria-hidden="true" />
          <span>{firebaseUser ? 'حسابي' : 'دخول'}</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setCurrentView('admin')}
            className="flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-rose-400"
          >
            <Shield className="h-5 w-5" aria-hidden="true" />
            <span>الإدارة</span>
          </button>
        )}
      </nav>

      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      {theaterOverlay}
    </div>
  );
}
