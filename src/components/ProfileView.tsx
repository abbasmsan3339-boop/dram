import { ArrowRight, Bookmark, Check, Clock, LogOut, Play, Shield, Trash2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { DramaSeries, FavoriteItem, UserProfileData, WatchProgressMap } from '../types/drama';
import { PosterImage } from './PosterImage';

interface ProfileViewProps {
  profile: UserProfileData;
  isAdmin: boolean;
  seriesList: DramaSeries[];
  favorites: FavoriteItem[];
  watchProgress: WatchProgressMap;
  onUpdateDisplayName: (newName: string) => Promise<void>;
  onOpenSeries: (series: DramaSeries, episodeNumber?: number) => void;
  onRemoveFavorite: (series: DramaSeries) => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
  onBack: () => void;
}

export function ProfileView({
  profile,
  isAdmin,
  seriesList,
  favorites,
  watchProgress,
  onUpdateDisplayName,
  onOpenSeries,
  onRemoveFavorite,
  onOpenAdmin,
  onLogout,
  onBack,
}: ProfileViewProps) {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [savingName, setSavingName] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const historyItems = Object.values(watchProgress).sort((a, b) => b.updatedAt - a.updatedAt);

  const initials = (profile.displayName || profile.email || 'م')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || nameInput.trim() === profile.displayName) return;
    setSavingName(true);
    try {
      await onUpdateDisplayName(nameInput.trim());
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 pb-20 md:pb-12">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span>العودة للرئيسية</span>
          </button>

          <h1 className="font-display text-base font-bold text-white">الملف الشخصي</h1>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8 space-y-10">
        {/* Account Card */}
        <section className="rounded-2xl border border-white/10 bg-[#121216] p-6">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 rounded-full border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-rose-500/30 bg-rose-600/20 font-display text-xl font-bold text-rose-300">
                  {initials}
                </div>
              )}
              <div>
                <h2 className="font-display text-xl font-bold text-white">{profile.displayName}</h2>
                <p className="mt-0.5 text-xs text-zinc-400" dir="ltr">
                  {profile.email}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400">
                  <span className="tabular-nums">{favorites.length}</span> في المفضلة ·{' '}
                  <span className="tabular-nums">{historyItems.length}</span> في سجل المشاهدة
                </p>
              </div>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>فتح لوحة تحكم المسؤول</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSaveName(e)}
            className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-end"
          >
            <div className="flex-1 max-w-sm">
              <label htmlFor="profile-display-name" className="block text-xs font-medium text-zinc-400 mb-1.5">
                الاسم المعروض
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-sm text-white focus:border-rose-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingName || !nameInput.trim() || nameInput.trim() === profile.displayName}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-40"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>تم الحفظ</span>
                </>
              ) : (
                <span>{savingName ? 'جاري الحفظ...' : 'تحديث الاسم'}</span>
              )}
            </button>
          </form>
        </section>

        {/* Watch History Section */}
        <section>
          <div className="mb-4 flex items-center gap-2">
            <Clock className="h-5 w-5 text-rose-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">سجل المشاهدة</h2>
          </div>

          {historyItems.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#121216] p-8 text-center text-sm text-zinc-400">
              لم تشاهد أي حلقات بعد. ابدأ بمشاهدة أي مسلسل ليظهر هنا.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {historyItems.map((item) => {
                const matchedSeries = seriesList.find((s) => s.id === item.seriesId);
                return (
                  <div
                    key={item.seriesId}
                    className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-[#121216] p-3.5"
                  >
                    <PosterImage
                      src={matchedSeries?.posterUrl || item.posterUrl}
                      alt={item.seriesTitle}
                      title={item.seriesTitle}
                      className="h-24 w-16 shrink-0 rounded-lg object-cover border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display truncate text-sm font-bold text-white">
                        {matchedSeries?.title || item.seriesTitle}
                      </h3>
                      <p className="mt-1 truncate text-xs text-zinc-400">
                        الحلقة <span className="tabular-nums">{item.episodeNumber}</span>
                        {item.episodeTitle ? ` · ${item.episodeTitle}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                        شوهد {item.watchedEpisodes.length} حلقات
                      </p>
                      {matchedSeries && (
                        <button
                          type="button"
                          onClick={() => onOpenSeries(matchedSeries, item.episodeNumber)}
                          className="mt-2.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>متابعة</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Saved Favorites Section */}
        <section>
          <div className="mb-4 flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">قائمة المفضلة</h2>
          </div>

          {favorites.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#121216] p-8 text-center text-sm text-zinc-400">
              قائمتك المفضلة فارغة حالياً. اضغط على أيقونة الحفظ لإضافة المسلسلات هنا.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {favorites.map((fav) => {
                const matchedSeries = seriesList.find((s) => s.id === fav.seriesId);
                return (
                  <div key={fav.seriesId} className="group flex flex-col">
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
                      <button
                        type="button"
                        onClick={() => matchedSeries && onOpenSeries(matchedSeries)}
                        disabled={!matchedSeries}
                        className="block h-full w-full"
                      >
                        <PosterImage
                          src={matchedSeries?.posterUrl || fav.posterUrl}
                          alt={fav.seriesTitle}
                          title={fav.seriesTitle}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      </button>

                      {matchedSeries && (
                        <button
                          type="button"
                          onClick={() => onRemoveFavorite(matchedSeries)}
                          aria-label={`إزالة ${fav.seriesTitle} من المفضلة`}
                          className="absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-zinc-200 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <h3 className="font-display mt-2 truncate text-sm font-bold text-white">
                      {matchedSeries?.title || fav.seriesTitle}
                    </h3>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
