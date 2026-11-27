import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DRAMA_SERIES } from '../data/dramas';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  DramaSeries,
  Episode,
  FavoriteItem,
  GenreKey,
  UserProfileData,
  VisualAtmosphere,
  WatchProgressItem,
  WatchProgressMap,
} from '../types/drama';
import { sanitizePosterUrl, sanitizeVideoUrl } from '../utils/urlSafety';

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

function buildDefaultSubtitles(seriesTitle: string, ep: { number: number; title: string; durationSec: number }) {
  return [
    {
      startSec: 0,
      endSec: ep.durationSec,
      speaker: seriesTitle,
      text: `${ep.title} — الحلقة ${ep.number}`,
    },
  ];
}

export async function ensureUserProfile(user: User): Promise<UserProfileData> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'مشاهد').trim().slice(0, 100);
  const safeEmail = (user.email || 'user@example.com').trim().slice(0, 160);
  const safePhoto = (user.photoURL || '').trim().slice(0, 1000);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        photoURL: safePhoto,
        role: 'user',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid: user.uid,
      displayName: snap.exists() ? String(snap.data().displayName || safeName) : safeName,
      email: safeEmail,
      photoURL: snap.exists() ? String(snap.data().photoURL ?? safePhoto) : safePhoto,
      role: 'user',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileName(uid: string, displayName: string, photoURL: string): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeName = displayName.trim().slice(0, 100);
  if (!safeName) return;

  try {
    await updateDoc(ref, {
      displayName: safeName,
      photoURL: photoURL.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSeriesCatalog(
  onData: (series: DramaSeries[], isEmptyInFirestore: boolean) => void
): () => void {
  const path = 'series';
  const q = query(collection(db, 'series'), orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onData([], true);
        return;
      }

      const items: DramaSeries[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const fallback = DRAMA_SERIES.find((s) => s.id === docSnap.id);
        return {
          id: docSnap.id,
          title: String(d.title || ''),
          synopsis: String(d.synopsis || ''),
          genreKey: (d.genreKey || 'thriller') as Exclude<GenreKey, 'all'>,
          genreLabel: String(d.genreLabel || 'دراما'),
          posterUrl: String(d.posterUrl || fallback?.posterUrl || ''),
          director: String(d.director || 'فريق ومضة'),
          cast: Array.isArray(d.cast) ? d.cast.map(String) : ['أبطال العمل'],
          year: String(d.year || '2026'),
          rating: String(d.rating || '4.9'),
          viewsLabel: String(d.viewsLabel || 'جديد'),
          accentHex: fallback?.accentHex || '#E11D48',
          episodeCount: typeof d.episodeCount === 'number' ? d.episodeCount : 0,
          likesCount: typeof d.likesCount === 'number' ? d.likesCount : 1200,
          createdBy: typeof d.createdBy === 'string' ? d.createdBy : undefined,
          episodes: fallback?.episodes ?? [],
        };
      });
      onData(items, false);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSeriesEpisodes(
  seriesId: string,
  seriesTitle: string,
  onData: (episodes: Episode[]) => void
): () => void {
  const path = `series/${seriesId}/episodes`;
  const q = query(
    collection(db, 'series', seriesId, 'episodes'),
    orderBy('number', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const fallbackSeries = DRAMA_SERIES.find((s) => s.id === seriesId);
      const episodes: Episode[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const num = typeof d.number === 'number' ? d.number : 1;
        const durationSec = typeof d.durationSec === 'number' ? d.durationSec : 45;
        const title = String(d.title || `الحلقة ${num}`);
        const fallbackEp = fallbackSeries?.episodes.find((e) => e.number === num);

        return {
          id: docSnap.id,
          seriesId,
          number: num,
          title,
          synopsis: String(d.synopsis || ''),
          durationSec,
          videoUrl: typeof d.videoUrl === 'string' && d.videoUrl ? d.videoUrl : undefined,
          isLocked: Boolean(d.isLocked),
          atmosphere: (d.atmosphere || fallbackEp?.atmosphere || 'rain') as VisualAtmosphere,
          tintHex: String(d.tintHex || fallbackEp?.tintHex || '#0F172A'),
          subtitles: fallbackEp?.subtitles ?? buildDefaultSubtitles(seriesTitle, { number: num, title, durationSec }),
        };
      });
      onData(episodes);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserFavorites(
  userId: string,
  onData: (items: FavoriteItem[]) => void
): () => void {
  const path = `users/${userId}/favorites`;
  const q = query(collection(db, 'users', userId, 'favorites'), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: FavoriteItem[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          seriesId: String(d.seriesId || docSnap.id),
          seriesTitle: String(d.seriesTitle || ''),
          posterUrl: String(d.posterUrl || ''),
          addedAt: toMillis(d.addedAt),
        };
      });
      items.sort((a, b) => b.addedAt - a.addedAt);
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserHistory(
  userId: string,
  onData: (historyMap: WatchProgressMap) => void
): () => void {
  const path = `users/${userId}/history`;
  const q = query(collection(db, 'users', userId, 'history'), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const map: WatchProgressMap = {};
      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const seriesId = String(d.seriesId || docSnap.id);
        map[seriesId] = {
          seriesId,
          seriesTitle: String(d.seriesTitle || ''),
          posterUrl: String(d.posterUrl || ''),
          episodeNumber: typeof d.episodeNumber === 'number' ? d.episodeNumber : 1,
          episodeTitle: String(d.episodeTitle || ''),
          currentSec: typeof d.currentSec === 'number' ? d.currentSec : 0,
          watchedEpisodes: Array.isArray(d.watchedEpisodes)
            ? d.watchedEpisodes.map(Number).filter(Number.isFinite)
            : [],
          updatedAt: toMillis(d.updatedAt),
        };
      });
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserLikes(
  userId: string,
  onData: (likedSeriesIds: string[]) => void
): () => void {
  const path = `users/${userId}/likes`;
  const q = query(collection(db, 'users', userId, 'likes'), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => String(d.data().seriesId || d.id)));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function toggleUserFavorite(
  userId: string,
  series: DramaSeries,
  currentlySaved: boolean
): Promise<void> {
  const path = `users/${userId}/favorites/${series.id}`;
  const ref = doc(db, 'users', userId, 'favorites', series.id);
  try {
    if (currentlySaved) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId,
        seriesId: series.id,
        seriesTitle: series.title.slice(0, 120),
        posterUrl: series.posterUrl.slice(0, 1000),
        addedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, currentlySaved ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function toggleUserLike(
  userId: string,
  seriesId: string,
  currentlyLiked: boolean
): Promise<void> {
  const path = `users/${userId}/likes/${seriesId}`;
  const ref = doc(db, 'users', userId, 'likes', seriesId);
  try {
    if (currentlyLiked) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId,
        seriesId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, currentlyLiked ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function saveWatchHistory(
  userId: string,
  series: DramaSeries,
  episodeNumber: number,
  episodeTitle: string,
  currentSec: number,
  watchedEpisodes: number[]
): Promise<void> {
  const path = `users/${userId}/history/${series.id}`;
  const ref = doc(db, 'users', userId, 'history', series.id);
  const safeWatched = watchedEpisodes.slice(0, 200);

  try {
    const existing = await getDoc(ref);
    const payload = {
      seriesTitle: series.title.slice(0, 120),
      posterUrl: series.posterUrl.slice(0, 1000),
      episodeNumber: Math.max(1, Math.floor(episodeNumber)),
      episodeTitle: episodeTitle.slice(0, 120),
      currentSec: Math.max(0, Math.floor(currentSec)),
      watchedEpisodes: safeWatched,
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        userId,
        seriesId: series.id,
        ...payload,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Admin Write Operations
export async function createSeriesInFirestore(
  adminUid: string,
  input: {
    title: string;
    synopsis: string;
    genreKey: Exclude<GenreKey, 'all'>;
    genreLabel: string;
    posterUrl: string;
    director: string;
    cast: string[];
  }
): Promise<string> {
  const seriesId = `series-${Date.now()}`;
  const path = `series/${seriesId}`;
  const ref = doc(db, 'series', seriesId);
  const safePoster = sanitizePosterUrl(
    input.posterUrl,
    '/src/assets/images/poster_heir_shadow_1795779165710.jpg'
  );

  try {
    await setDoc(ref, {
      title: input.title.trim().slice(0, 120),
      synopsis: input.synopsis.trim().slice(0, 1200),
      genreKey: input.genreKey,
      genreLabel: input.genreLabel.trim().slice(0, 60),
      posterUrl: safePoster.slice(0, 1000),
      director: (input.director.trim() || 'فريق ومضة').slice(0, 100),
      cast: input.cast.length > 0 ? input.cast.slice(0, 10) : ['أبطال العمل'],
      year: String(new Date().getFullYear()),
      rating: '5.0',
      viewsLabel: 'جديد',
      episodeCount: 0,
      likesCount: 100,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return seriesId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSeriesInFirestore(seriesId: string): Promise<void> {
  const path = `series/${seriesId}`;
  try {
    const epsSnap = await getDocs(
      query(collection(db, 'series', seriesId, 'episodes'), where('seriesId', '==', seriesId))
    );
    const batch = writeBatch(db);
    epsSnap.docs.forEach((epDoc) => {
      batch.delete(epDoc.ref);
    });
    batch.delete(doc(db, 'series', seriesId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertEpisodeInFirestore(
  seriesId: string,
  input: {
    episodeId?: string;
    number: number;
    title: string;
    synopsis: string;
    durationSec: number;
    videoUrl?: string;
    isLocked: boolean;
  }
): Promise<void> {
  const isEdit = Boolean(input.episodeId);
  const episodeId = input.episodeId || `ep-${Date.now()}`;
  const path = `series/${seriesId}/episodes/${episodeId}`;
  const epRef = doc(db, 'series', seriesId, 'episodes', episodeId);
  const safeVideo = sanitizeVideoUrl(input.videoUrl) || '';

  try {
    if (isEdit) {
      await updateDoc(epRef, {
        number: Math.max(1, Math.floor(input.number)),
        title: input.title.trim().slice(0, 120),
        synopsis: input.synopsis.trim().slice(0, 800),
        durationSec: Math.min(7200, Math.max(5, Math.floor(input.durationSec))),
        videoUrl: safeVideo.slice(0, 1000),
        isLocked: Boolean(input.isLocked),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(epRef, {
        seriesId,
        number: Math.max(1, Math.floor(input.number)),
        title: input.title.trim().slice(0, 120),
        synopsis: input.synopsis.trim().slice(0, 800),
        durationSec: Math.min(7200, Math.max(5, Math.floor(input.durationSec))),
        videoUrl: safeVideo.slice(0, 1000),
        isLocked: Boolean(input.isLocked),
        atmosphere: 'rain',
        tintHex: '#0F172A',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Keep parent episodeCount synchronized
    const epsSnap = await getDocs(
      query(collection(db, 'series', seriesId, 'episodes'), where('seriesId', '==', seriesId))
    );
    await updateDoc(doc(db, 'series', seriesId), {
      episodeCount: epsSnap.size,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteEpisodeInFirestore(seriesId: string, episodeId: string): Promise<void> {
  const path = `series/${seriesId}/episodes/${episodeId}`;
  try {
    await deleteDoc(doc(db, 'series', seriesId, 'episodes', episodeId));
    const epsSnap = await getDocs(
      query(collection(db, 'series', seriesId, 'episodes'), where('seriesId', '==', seriesId))
    );
    await updateDoc(doc(db, 'series', seriesId), {
      episodeCount: epsSnap.size,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedInitialCatalogInFirestore(adminUid: string): Promise<void> {
  const path = 'series';
  try {
    const existing = await getDocs(query(collection(db, 'series'), orderBy('createdAt', 'desc')));
    if (!existing.empty) return;

    for (const series of DRAMA_SERIES) {
      const seriesRef = doc(db, 'series', series.id);
      await setDoc(seriesRef, {
        title: series.title.slice(0, 120),
        synopsis: series.synopsis.slice(0, 1200),
        genreKey: series.genreKey,
        genreLabel: series.genreLabel.slice(0, 60),
        posterUrl: series.posterUrl.slice(0, 1000),
        director: series.director.slice(0, 100),
        cast: series.cast.slice(0, 10),
        year: series.year,
        rating: series.rating,
        viewsLabel: series.viewsLabel,
        episodeCount: series.episodes.length,
        likesCount: 12000,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      series.episodes.forEach((ep, index) => {
        const epId = `ep-${ep.number}`;
        const epRef = doc(db, 'series', series.id, 'episodes', epId);
        batch.set(epRef, {
          seriesId: series.id,
          number: ep.number,
          title: ep.title.slice(0, 120),
          synopsis: ep.synopsis.slice(0, 800),
          durationSec: ep.durationSec,
          videoUrl: '',
          isLocked: index >= 3,
          atmosphere: ep.atmosphere,
          tintHex: ep.tintHex,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
