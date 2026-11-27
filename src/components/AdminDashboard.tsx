import {
  ArrowRight,
  Database,
  Film,
  Lock,
  LogOut,
  Pencil,
  Play,
  Plus,
  Trash2,
  Upload,
  Unlock,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { GENRE_TABS } from '../data/dramas';
import {
  createSeriesInFirestore,
  deleteEpisodeInFirestore,
  deleteSeriesInFirestore,
  seedInitialCatalogInFirestore,
  subscribeSeriesEpisodes,
  upsertEpisodeInFirestore,
} from '../services/dramaService';
import { DramaSeries, Episode, GenreKey } from '../types/drama';
import { sanitizePosterUrl, sanitizeVideoUrl } from '../utils/urlSafety';
import { PosterImage } from './PosterImage';

interface AdminDashboardProps {
  adminUid: string;
  adminEmail: string;
  seriesList: DramaSeries[];
  isFirestoreEmpty: boolean;
  onPreviewEpisode: (series: DramaSeries, episodeNumber: number) => void;
  onLogout: () => void;
  onBackToSite: () => void;
}

const POSTER_PRESETS = [
  { label: 'تشويق  ليلي', url: '/src/assets/images/poster_heir_shadow_1795779165710.jpg' },
  { label: 'رومانسي عصري', url: '/src/assets/images/poster_year_contract_1795779166394.jpg' },
  { label: 'غموض وقطار', url: '/src/assets/images/poster_last_train_1795779167208.jpg' },
  { label: 'دراما شركات', url: '/src/assets/images/poster_fortieth_floor_1795779167591.jpg' },
  { label: 'قصر تاريخي', url: '/src/assets/images/poster_old_manor_1795779168709.jpg' },
  { label: 'أكشن وغموض', url: '/src/assets/images/poster_midnight_cipher_1795779169249.jpg' },
];

const GENRE_OPTIONS = GENRE_TABS.filter((t) => t.key !== 'all') as Array<{
  key: Exclude<GenreKey, 'all'>;
  label: string;
}>;

export function AdminDashboard({
  adminUid,
  adminEmail,
  seriesList,
  isFirestoreEmpty,
  onPreviewEpisode,
  onLogout,
  onBackToSite,
}: AdminDashboardProps) {
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(seriesList[0]?.id ?? '');
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Add Series Form State
  const [newTitle, setNewTitle] = useState('');
  const [newGenreKey, setNewGenreKey] = useState<Exclude<GenreKey, 'all'>>('thriller');
  const [newSynopsis, setNewSynopsis] = useState('');
  const [newDirector, setNewDirector] = useState('');
  const [newCast, setNewCast] = useState('');
  const [newPosterUrl, setNewPosterUrl] = useState(POSTER_PRESETS[0].url);
  const [seriesSaving, setSeriesSaving] = useState(false);
  const [seriesFeedback, setSeriesFeedback] = useState<string | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);
const [posterUploading, setPosterUploading] = useState(false);
  
  // Add / Edit Episode Form State
  const [editingEpisodeId, setEditingEpisodeId] = useState<string | null>(null);
  const [epNumber, setEpNumber] = useState('1');
  const [epTitle, setEpTitle] = useState('');
  const [epVideoUrl, setEpVideoUrl] = useState('');
  const [epDurationSec, setEpDurationSec] = useState('45');
  const [epSynopsis, setEpSynopsis] = useState('');
  const [epIsLocked, setEpIsLocked] = useState(false);
  const [epSaving, setEpSaving] = useState(false);
  const [epFeedback, setEpFeedback] = useState<string | null>(null);
  const [epError, setEpError] = useState<string | null>(null);

  const selectedSeries = seriesList.find((s) => s.id === selectedSeriesId) ?? seriesList[0] ?? null;

  useEffect(() => {
    if (!selectedSeries && seriesList.length > 0) {
      setSelectedSeriesId(seriesList[0].id);
    }
  }, [selectedSeries, seriesList]);

  // Subscribe live to Firestore episodes for the selected series
  useEffect(() => {
    if (!selectedSeries || isFirestoreEmpty) {
      setEpisodes(selectedSeries?.episodes ?? []);
      return;
    }
    const unsub = subscribeSeriesEpisodes(selectedSeries.id, selectedSeries.title, (eps) => {
      setEpisodes(eps);
    });
    return () => unsub();
  }, [isFirestoreEmpty, selectedSeries]);

  const nextSuggestedNumber =
    episodes.reduce((max, ep) => Math.max(max, ep.number), 0) + 1;

  useEffect(() => {
    if (!editingEpisodeId) {
      setEpNumber(String(nextSuggestedNumber));
    }
  }, [editingEpisodeId, nextSuggestedNumber, selectedSeriesId]);

  const handleSeedCatalog = async () => {
    setSeeding(true);
    setSeriesError(null);
    try {
      await seedInitialCatalogInFirestore(adminUid);
      setSeriesFeedback('تم نشر المسلسلات الافتراضية في قاعدة بيانات Firestore.');
      window.setTimeout(() => setSeriesFeedback(null), 4000);
    } catch {
      setSeriesError('تعذر نشر المسلسلات الافتراضية، تحقق من صلاحيات الحساب.');
    } finally {
      setSeeding(false);
    }
  };
    const handlePosterFileChange = async (file: File | undefined) => {
    if (!file) return;
    setSeriesError(null);

    if (!file.type.startsWith('image/')) {
      setSeriesError('يرجى اختيار ملف صورة صالح من المعرض.');
      return;
    }

    setPosterUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);

      const res = await fetch('https://api.imgbb.com/1/upload?key=Bc85aff165d25083824b84db56cf1315', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        throw new Error('upload_failed');
      }

      const data = (await res.json()) as {
        data?: { url?: string; display_url?: string };
      };
      const uploadedUrl = data.data?.display_url || data.data?.url;
      if (!uploadedUrl) {
        throw new Error('missing_url');
      }

      setNewPosterUrl(uploadedUrl);
      setSeriesFeedback('تم رفع صورة البوستر وتجهيز رابطها العام.');
      window.setTimeout(() => setSeriesFeedback(null), 3000);
    } catch {
      setSeriesError('تعذر رفع الصورة، تأكد من مفتاح ImgBB أو الاتصال.');
    } finally {
      setPosterUploading(false);
    }
  };

  
  const handleCreateSeries = async (e: FormEvent) => {
    e.preventDefault();
    setSeriesError(null);
    const title = newTitle.trim();
    if (!title) return;

    const genreObj = GENRE_OPTIONS.find((g) => g.key === newGenreKey) ?? GENRE_OPTIONS[0];
    const safePoster = sanitizePosterUrl(newPosterUrl, POSTER_PRESETS[0].url);
    const castArr = newCast
      .split('،')
      .join(',')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    setSeriesSaving(true);
    try {
      const createdId = await createSeriesInFirestore(adminUid, {
        title,
        synopsis: newSynopsis.trim() || 'مسلسل قصير عمودي مضاف عبر لوحة تحكم المسؤول.',
        genreKey: genreObj.key,
        genreLabel: genreObj.label,
        posterUrl: safePoster,
        director: newDirector,
        cast: castArr,
      });
      setSelectedSeriesId(createdId);
      setNewTitle('');
      setNewSynopsis('');
      setNewDirector('');
      setNewCast('');
      setSeriesFeedback(`تم نشر "${title}" في قاعدة البيانات بنجاح.`);
      window.setTimeout(() => setSeriesFeedback(null), 3500);
    } catch {
      setSeriesError('تعذر حفظ المسلسل في Firestore. تأكد من تسجيل الدخول بالبريد المصرح.');
    } finally {
      setSeriesSaving(false);
    }
  };

  const handleDeleteSeries = async (seriesId: string) => {
    setSeriesError(null);
    try {
      await deleteSeriesInFirestore(seriesId);
    } catch {
      setSeriesError('تعذر حذف المسلسل من قاعدة البيانات.');
    }
  };

  const startEditEpisode = (ep: Episode) => {
    setEditingEpisodeId(ep.id);
    setEpNumber(String(ep.number));
    setEpTitle(ep.title);
    setEpVideoUrl(ep.videoUrl || '');
    setEpDurationSec(String(ep.durationSec));
    setEpSynopsis(ep.synopsis || '');
    setEpIsLocked(Boolean(ep.isLocked));
    setEpError(null);
    setEpFeedback(null);
  };

  const cancelEditEpisode = () => {
    setEditingEpisodeId(null);
    setEpTitle('');
    setEpVideoUrl('');
    setEpSynopsis('');
    setEpDurationSec('45');
    setEpIsLocked(false);
    setEpNumber(String(nextSuggestedNumber));
    setEpError(null);
  };

  const handleSaveEpisode = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSeries) return;
    setEpError(null);

    const title = epTitle.trim();
    if (!title) {
      setEpError('يرجى إدخال عنوان الحلقة.');
      return;
    }

    const parsedNum = Number.parseInt(epNumber, 10);
    const number = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : nextSuggestedNumber;

    const rawVideo = epVideoUrl.trim();
    if (rawVideo.length > 0 && !sanitizeVideoUrl(rawVideo)) {
      setEpError('يرجى إدخال رابط فيديو صالح يبدأ بـ https:// أو http://');
      return;
    }

    const parsedDuration = Number.parseInt(epDurationSec, 10);
    const durationSec =
      Number.isFinite(parsedDuration) && parsedDuration >= 5 ? parsedDuration : 45;

    setEpSaving(true);
    try {
      await upsertEpisodeInFirestore(selectedSeries.id, {
        episodeId: editingEpisodeId ?? undefined,
        number,
        title,
        synopsis: epSynopsis.trim() || `أحداث الحلقة ${number} من مسلسل ${selectedSeries.title}.`,
        durationSec,
        videoUrl: rawVideo || undefined,
        isLocked: epIsLocked,
      });

      const wasEdit = Boolean(editingEpisodeId);
      cancelEditEpisode();
      setEpFeedback(
        wasEdit
          ? `تم تحديث الحلقة ${number} في Firestore.`
          : `تمت إضافة الحلقة ${number} إلى قاعدة البيانات.`
      );
      window.setTimeout(() => setEpFeedback(null), 3500);
    } catch {
      setEpError('تعذر حفظ الحلقة في Firestore. تأكد من أن البيانات صحيحة.');
    } finally {
      setEpSaving(false);
    }
  };

  const handleDeleteEpisode = async (episodeId: string) => {
    if (!selectedSeries) return;
    setEpError(null);
    try {
      await deleteEpisodeInFirestore(selectedSeries.id, episodeId);
      if (editingEpisodeId === episodeId) {
        cancelEditEpisode();
      }
    } catch {
      setEpError('تعذر حذف الحلقة من Firestore.');
    }
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 pb-16">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090B]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/10"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>العودة للموقع</span>
            </button>
            <div>
              <h1 className="font-display text-base sm:text-lg font-bold text-white">
                لوحة تحكم المسؤول
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-xs text-zinc-400" dir="ltr">
              {adminEmail}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {isFirestoreEmpty && (
          <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-amber-200">
                قاعدة بيانات Firestore فارغة حالياً
              </h2>
              <p className="mt-1 text-xs text-amber-100/80">
                يظهر حالياً العرض التمهيدي فقط. اضغط لنشر المسلسلات الافتراضية الستة في قاعدة البيانات المشتركة لجميع المستخدمين، أو أضف مسلسلك الأول مباشرة.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedCatalog()}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span>{seeding ? 'جاري النشر...' : 'نشر المسلسلات الافتراضية'}</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[380px_1fr]">
          {/* Column 1: Add New Series */}
          <section className="h-fit rounded-2xl border border-white/10 bg-[#121216] p-6">
            <h2 className="font-display text-lg font-bold text-white">إضافة مسلسل جديد</h2>
            <p className="mt-1 text-xs text-zinc-400">
              يتم الحفظ في قاعدة بيانات Firestore ليظهر فوراً لكل المستخدمين.
            </p>

            <form onSubmit={(e) => void handleCreateSeries(e)} className="mt-5 space-y-4">
              <div>
                <label htmlFor="series-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  العنوان *
                </label>
                <input
                  id="series-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="مثال: سر الغرفة السابعة"
                  className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="series-genre" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  التصنيف
                </label>
                <select
                  id="series-genre"
                  value={newGenreKey}
                  onChange={(e) => setNewGenreKey(e.target.value as Exclude<GenreKey, 'all'>)}
                  className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm text-white focus:border-rose-500 focus:outline-none"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="series-synopsis" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  القصة
                </label>
                <textarea
                  id="series-synopsis"
                  rows={3}
                  value={newSynopsis}
                  onChange={(e) => setNewSynopsis(e.target.value)}
                  placeholder="ملخص أحداث المسلسل..."
                  className="w-full rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="series-director" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    المخرج
                  </label>
                  <input
                    id="series-director"
                    type="text"
                    value={newDirector}
                    onChange={(e) => setNewDirector(e.target.value)}
                    placeholder="اسم المخرج"
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="series-cast" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    الأبطال
                  </label>
                  <input
                    id="series-cast"
                    type="text"
                    value={newCast}
                    onChange={(e) => setNewCast(e.target.value)}
                    placeholder="اسم1، اسم2"
                    className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                              
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="series-poster" className="block text-xs font-medium text-zinc-300">
                    رابط البوستر (أو اختر من المعرض / غلاف طولي)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 transition-colors hover:bg-white/10">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{posterUploading ? 'جاري الرفع...' : 'اختيار من المعرض'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={posterUploading}
                      onChange={(e) => {
                        void handlePosterFileChange(e.target.files?.[0]);
                        e.currentTarget.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                <input
                  id="series-poster"
                  type="text"
                  value={newPosterUrl}
                  onChange={(e) => setNewPosterUrl(e.target.value)}
                  placeholder="https://..."
                  dir="ltr"
                  className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />

                <div className="mt-2.5 grid grid-cols-6 gap-2">
                  {POSTER_PRESETS.map((preset) => {
                    const active = newPosterUrl === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setNewPosterUrl(preset.url)}
                        title={preset.label}
                        className={`relative aspect-[3/4] overflow-hidden rounded-lg border transition-all ${
                          active
                            ? 'border-rose-500 ring-2 ring-rose-500/40'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <PosterImage
                          src={preset.url}
                          alt={preset.label}
                          title={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

                <div className="mt-2.5 grid grid-cols-6 gap-2">
                  {POSTER_PRESETS.map((preset) => {
                    const active = newPosterUrl === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setNewPosterUrl(preset.url)}
                        title={preset.label}
                        className={`relative aspect-[3/4] overflow-hidden rounded-lg border transition-all ${
                          active
                            ? 'border-rose-500 ring-2 ring-rose-500/40'
                            : 'border-white/10 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <PosterImage
                          src={preset.url}
                          alt={preset.label}
                          title={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {seriesError && (
                <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {seriesError}
                </p>
              )}

              {seriesFeedback && (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  {seriesFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={seriesSaving}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{seriesSaving ? 'جاري النشر...' : 'نشر المسلسل'}</span>
              </button>
            </form>
          </section>

          {/* Column 2: Series List & Episodes Management */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-white/10 bg-[#121216] p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    المسلسلات (<span className="tabular-nums">{seriesList.length}</span>)
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    اختر مسلسلاً لإضافة حلقاته أو تعديلها أو حذفها
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {seriesList.map((series) => {
                  const isSelected = selectedSeries?.id === series.id;
                  const count = series.episodeCount ?? series.episodes.length;
                  return (
                    <div
                      key={series.id}
                      className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                        isSelected
                          ? 'border-rose-500/60 bg-rose-500/10'
                          : 'border-white/10 bg-zinc-900/60 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSeriesId(series.id);
                          cancelEditEpisode();
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-right"
                      >
                        <PosterImage
                          src={series.posterUrl}
                          alt={series.title}
                          title={series.title}
                          className="h-16 w-12 shrink-0 rounded-lg object-cover border border-white/10"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display truncate text-sm font-bold text-white">
                            {series.title}
                          </h3>
                          <p className="mt-1 text-xs text-zinc-400">
                            {series.genreLabel} ·{' '}
                            <span className="tabular-nums">{count}</span> حلقات
                          </p>
                        </div>
                      </button>

                      {!isFirestoreEmpty && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteSeries(series.id)}
                          aria-label={`حذف مسلسل ${series.title}`}
                          title="حذف المسلسل"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {selectedSeries && (
              <section className="rounded-2xl border border-white/10 bg-[#121216] p-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      إدارة حلقات: {selectedSeries.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      إضافة وتعديل وحذف الحلقات وتحديد حالة الوصول (مجانية أم مقفلة)
                    </p>
                  </div>
                  {episodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPreviewEpisode(selectedSeries, episodes[0].number)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Play className="h-3.5 w-3.5 fill-current text-rose-400" aria-hidden="true" />
                      <span>تشغيل في المشغل العمودي</span>
                    </button>
                  )}
                </div>

                {/* Add / Edit Episode Form */}
                <form
                  onSubmit={(e) => void handleSaveEpisode(e)}
                  className="mt-5 space-y-4 border-b border-white/10 pb-6"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">
                      {editingEpisodeId ? 'تعديل الحلقة المحددة' : 'إضافة حلقة جديدة'}
                    </h3>
                    {editingEpisodeId && (
                      <button
                        type="button"
                        onClick={cancelEditEpisode}
                        className="text-xs text-zinc-400 hover:text-white"
                      >
                        إلغاء التعديل
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-2">
                      <label htmlFor="ep-number" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        رقم الحلقة *
                      </label>
                      <input
                        id="ep-number"
                        type="number"
                        min={1}
                        required
                        value={epNumber}
                        onChange={(e) => setEpNumber(e.target.value)}
                        className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm tabular-nums text-white focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-7">
                      <label htmlFor="ep-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        عنوان الحلقة *
                      </label>
                      <input
                        id="ep-title"
                        type="text"
                        required
                        value={epTitle}
                        onChange={(e) => setEpTitle(e.target.value)}
                        placeholder="مثال: المواجهة الأولى"
                        className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label htmlFor="ep-duration" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        المدة (ثانية)
                      </label>
                      <input
                        id="ep-duration"
                        type="number"
                        min={5}
                        max={7200}
                        value={epDurationSec}
                        onChange={(e) => setEpDurationSec(e.target.value)}
                        className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3 text-sm tabular-nums text-white focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-8">
                      <label htmlFor="ep-video-url" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        رابط الفيديو (MP4 / WebM)
                      </label>
                      <input
                        id="ep-video-url"
                        type="text"
                        value={epVideoUrl}
                        onChange={(e) => setEpVideoUrl(e.target.value)}
                        placeholder="https://example.com/episode.mp4"
                        dir="ltr"
                        className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-xs text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <span className="block text-xs font-medium text-zinc-300 mb-1.5">
                        حالة الحلقة
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-zinc-900 p-1">
                        <button
                          type="button"
                          onClick={() => setEpIsLocked(false)}
                          className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                            !epIsLocked
                              ? 'bg-emerald-600 text-white'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>مجانية</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEpIsLocked(true)}
                          className={`flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors ${
                            epIsLocked
                              ? 'bg-amber-500 text-zinc-950'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>مقفلة</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label htmlFor="ep-synopsis" className="block text-xs font-medium text-zinc-300 mb-1.5">
                        ملخص الحلقة (اختياري)
                      </label>
                      <input
                        id="ep-synopsis"
                        type="text"
                        value={epSynopsis}
                        onChange={(e) => setEpSynopsis(e.target.value)}
                        placeholder="وصف مختصر للحلقة..."
                        className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-xs text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={epSaving || isFirestoreEmpty}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50"
                    >
                      {editingEpisodeId ? (
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {epSaving
                          ? 'جاري الحفظ...'
                          : editingEpisodeId
                            ? 'حفظ التعديلات'
                            : 'إضافة الحلقة'}
                      </span>
                    </button>
                  </div>

                  {isFirestoreEmpty && (
                    <p className="text-xs text-amber-300">
                      ملاحظة: انشر المسلسلات الافتراضية أو أضف مسلسلاً جديداً أعلاه أولاً لإضافة الحلقات في Firestore.
                    </p>
                  )}

                  {epError && (
                    <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                      {epError}
                    </p>
                  )}

                  {epFeedback && (
                    <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                      {epFeedback}
                    </p>
                  )}
                </form>

                {/* Episodes List */}
                <div className="mt-5">
                  {episodes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
                      <Film className="mx-auto mb-2 h-6 w-6 text-zinc-500" aria-hidden="true" />
                      <p className="text-sm text-zinc-400">
                        لا توجد حلقات في هذا المسلسل بعد.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {episodes.map((ep) => (
                        <div
                          key={ep.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 text-xs font-bold tabular-nums text-white">
                              {ep.number}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white">
                                {ep.title}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-zinc-400">
                                <span className="tabular-nums">{ep.durationSec} ث</span>
                                <span aria-hidden="true"> · </span>
                                <span className={ep.isLocked ? 'text-amber-400' : 'text-emerald-400'}>
                                  {ep.isLocked ? 'مقفلة للأعضاء' : 'مجانية'}
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span dir="ltr">
                                  {ep.videoUrl ? ep.videoUrl : 'عرض سينمائي تفاعلي'}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPreviewEpisode(selectedSeries, ep.number)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                            >
                              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                              <span>تشغيل</span>
                            </button>
                            {!isFirestoreEmpty && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEditEpisode(ep)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>تعديل</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEpisode(ep.id)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/20 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>حذف</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
