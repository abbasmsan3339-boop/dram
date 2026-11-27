# Security Specification: Wamda Drama Firestore Rules

## 1. Data Invariants
1. Only a verified administrator (`abbasmsan3339@gmail.com` with `email_verified == true` or a registered `/admins/{uid}` document) may create, update, or delete `/series/{seriesId}` or `/series/{seriesId}/episodes/{episodeId}`.
2. User profiles (`/users/{userId}`) contain PII (`email`) and are strictly readable and writable only by the owning user (`request.auth.uid == userId`) or an administrator.
3. Users cannot self-assign `role: "admin"` on profile creation or update; `role` must be `"user"` and immutable.
4. Favorites, Watch History, and Likes under `/users/{userId}/...` can only be read, created, updated, or deleted by the owning user (`request.auth.uid == userId`).
5. All document IDs (`seriesId`, `episodeId`, `userId`) must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
6. All timestamps (`createdAt`, `updatedAt`, `addedAt`) must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated series creation**: Anonymous/guest creates `/series/hacked` -> DENIED (`isAdmin()` fails).
2. **Non-admin verified user creates series**: Standard user `uid=user1` creates `/series/my-show` -> DENIED (`isAdmin()` fails).
3. **Unverified admin email spoof**: Attacker signs up with `email: "abbasmsan3339@gmail.com"` where `email_verified: false` and tries to create `/series/spoof` -> DENIED (`email_verified == true` check fails).
4. **Shadow field on series**: Admin sends `{ title: "A", ..., isOfficial: true }` -> DENIED (`keys().hasOnly(...)` rejects shadow fields).
5. **Orphaned episode creation**: Admin creates `/series/nonexistent/episodes/ep1` -> DENIED (`exists(/databases/.../series/nonexistent)` fails).
6. **Self-escalation on user profile**: User creates `/users/user1` with `{ role: "admin" }` -> DENIED (`role == 'user'` check fails).
7. **PII cross-read**: Signed-in `user2` attempts `get(/users/user1)` -> DENIED (`isOwner(userId)` fails).
8. **User list scraping**: Signed-in `user2` attempts `list(/users)` -> DENIED (`allow list: if isAdmin()`).
9. **Favorite ID spoofing**: `user1` writes `/users/user2/favorites/s1` -> DENIED (`isOwner(userId)` fails).
10. **Watch history array bloat**: `user1` writes `watchedEpisodes` with 500 items -> DENIED (`watchedEpisodes.size() <= 200` fails).
11. **Oversized string DoW attack**: `user1` writes 50KB `displayName` -> DENIED (`displayName.size() <= 100` fails).
12. **Client-forged timestamp**: `user1` writes `/users/user1/history/s1` with `updatedAt: 2020-01-01` -> DENIED (`updatedAt == request.time` fails).
