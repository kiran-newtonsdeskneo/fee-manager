# Fee Manager — Codebase Audit Report

**Audit Date:** 2026-12-13  
**Scope:** Full read-only audit of the existing repository (no code modified).  
**App Version:** `APP_VERSION = 1`, `SCHEMA_VERSION = 1` (`src/types.ts`)

---

## 1. FEATURE STATUS

| Area | Feature / Requirement | Status | Implementing File(s) & Honest Notes |
| --- | --- | --- | --- |
| **Auth** | Login (email + password) | **Done** | `src/screens/LoginScreen.tsx`, `src/data/ops.ts` (`loginWithEmail`) |
| **Auth** | No sign-up screen | **Done** | `src/screens/LoginScreen.tsx` (sign-in form only) |
| **Auth** | "Account not active" handling | **Done** | `src/data/ops.ts` (`loginWithEmail`), `src/App.tsx` (`subscribeUserProfile` signs out inactive/missing users), `src/i18n/translations.ts` |
| **Auth** | Forgot password | **Missing** | Not present in `src/screens/LoginScreen.tsx` or `src/data/ops.ts` (`sendPasswordResetEmail` is not implemented) |
| **Auth** | Friendly error messages | **Done** | `src/i18n/translations.ts` (`getFriendlyErrorMessage`) |
| **Roles** | Admin role (full access) | **Done** | `src/App.tsx`, `src/screens/SettingsScreen.tsx`, `src/screens/StudentsScreen.tsx`, `src/screens/StudentDetailScreen.tsx`, `src/data/ops.ts` |
| **Roles** | Teacher role (restricted to `classIds`, read-only) | **Done** | `src/data/ops.ts`, `src/App.tsx`, `src/screens/HomeScreen.tsx`, `src/screens/StudentsScreen.tsx`, `src/screens/StudentDetailScreen.tsx`, `src/screens/SettingsScreen.tsx` |
| **Roles** | Student role placeholder | **Done** | `src/App.tsx`, `src/screens/PlaceholderScreen.tsx` |
| **Roles** | Teacher queries filtered by `classId` (chunks of 30) | **Partial** | `performInitialSync`, `subscribeClasses`, `subscribeStudents`, and `subscribeLedgerSyncWatchers` in `src/data/ops.ts` filter by `classId` (or `documentId`) in chunks of 30. **Gap:** `subscribeStudentCharges` (`src/data/ops.ts`) queries `charges` by `studentId` and `voided` only, without a `classId` filter. |
| **Core Screens** | Home (summary cards + class list) | **Done** | `src/screens/HomeScreen.tsx` |
| **Core Screens** | Students list and search | **Done** | `src/screens/StudentsScreen.tsx` |
| **Core Screens** | Student detail | **Done** | `src/screens/StudentDetailScreen.tsx` (shows profile, admin actions, and charges list) |
| **Core Screens** | Add / Edit student (opening dues, unique roll per class) | **Done** | `src/screens/StudentFormScreen.tsx`, `src/data/ops.ts` (`createStudent`, `updateStudent`, `isRollTakenInClass`) |
| **Core Screens** | Move class (both classes updated) | **Done** | `src/components/MoveClassModal.tsx`, `src/data/ops.ts` (`moveStudent` updates `fromClassId` and `toClassId` counts & dues) |
| **Core Screens** | Deactivate (student, class, user) | **Done** | `src/screens/StudentDetailScreen.tsx` (`deactivateStudent`), `src/screens/SettingsScreen.tsx` (`deactivateClass`, `reactivateClass`, `updateUserAccount`) |
| **Settings** | Classes management | **Done** | `src/screens/SettingsScreen.tsx`, `src/data/ops.ts` (`createClass`, `updateClass`, `deactivateClass`, `reactivateClass`) |
| **Settings** | Users management (secondary Firebase app) | **Done** | `src/screens/SettingsScreen.tsx`, `src/data/ops.ts` (`createUserAccount` uses secondary `initializeApp` + `deleteApp`, `updateUserAccount`, `subscribeUsers`). Note: UI creates teacher accounts only, not new admins. |
| **Settings** | Institute profile | **Done** | `src/screens/SettingsScreen.tsx`, `src/data/ops.ts` (`saveAppConfig`, `subscribeAppConfig`) |
| **i18n** | Language toggle (Bengali / English) | **Done** | `src/App.tsx`, `src/screens/LoginScreen.tsx`, `src/screens/SettingsScreen.tsx`, `src/i18n/translations.ts` |
| **Data Contract v1** | `schemaVersion: 1` on every new document | **Done** | `src/types.ts` (`SCHEMA_VERSION = 1`), `src/data/ops.ts` (included on new `users`, `classes`, `students`, `charges`, `auditLogs`, `settings/appConfig`) |
| **Data Contract v1** | Balances changed only with `increment()` inside `writeBatch` | **Partial** | Normal mutations (`createStudent`, `updateStudent`, `moveStudent`, `deactivateStudent`) use `increment()` inside `writeBatch`. Exception: `applyBalanceRecalculation` (`src/data/ops.ts`) sets exact recalculated `balance` / `totalDues` / `studentCount` values inside `writeBatch` as an admin repair tool. |
| **Data Contract v1** | No `runTransaction` | **Done** | `src/data/ops.ts` (only `writeBatch` is used; `runTransaction` is never imported or called) |
| **Data Contract v1** | No hard delete | **Done** | `src/data/ops.ts` (all entity removals use `active: false`) |
| **Data Contract v1** | Audit log entries in the same batch | **Done** | `src/data/ops.ts` (`addAuditLogToBatch` called inside every write batch) |
| **Data Contract v1** | `APP_VERSION` and `minVersion` check | **Done** | `src/types.ts`, `src/App.tsx` (blocking update screen), `src/data/ops.ts` (`setWritesLockedByVersion`, `assertWritesAllowed`) |
| **Offline-First** | Persistent cache with unlimited size | **Done** | `src/firebase.ts` (`persistentLocalCache` + `persistentMultipleTabManager` + `CACHE_SIZE_UNLIMITED`) |
| **Offline-First** | First-login download screen | **Done** | `src/screens/InitialSyncScreen.tsx`, `src/App.tsx`, `src/data/ops.ts` (`performInitialSync`) |
| **Offline-First** | Sync status bar | **Done** | `src/components/SyncStatusBar.tsx`, `src/App.tsx` (online/offline + pending changes count) |
| **Offline-First** | Clock / tick per record | **Done** | `src/components/SyncBadge.tsx` (used in `HomeScreen.tsx`, `StudentsScreen.tsx`, `StudentDetailScreen.tsx`, `SettingsScreen.tsx`) |
| **Offline-First** | Logout and clear-data warnings | **Done** | `src/App.tsx` (sidebar logout), `src/screens/SettingsScreen.tsx` (logout + clear offline data dialogs include unsynced count warning) |
| **Offline-First** | Online-only guards | **Done** | `LoginScreen.tsx`, `InitialSyncScreen.tsx`, `SettingsScreen.tsx`, `RecalculateBalancesCard.tsx`, `App.tsx`, `src/data/ops.ts` (`assertOnline`) |
| **Offline-First** | Recalculate balances tool | **Done** | `src/components/RecalculateBalancesCard.tsx`, `src/data/ops.ts` (`previewBalanceRecalculation`, `applyBalanceRecalculation`) |
| **Offline-First** | `navigator.storage.persist()` | **Done** | `src/data/ops.ts` (`requestPersistentStorage`, called after login, profile load, and initial sync) |
| **PWA & Deploy** | Manifest | **Done** | `vite.config.ts` (`manifest` with `id`, `start_url`, `scope`, relative icons) + `public/` icon assets |
| **PWA & Deploy** | Service worker | **Done** | `vite.config.ts` (`VitePWA` `autoUpdate`), `src/pwaUpdate.ts`, `src/components/PWAUpdateBanner.tsx`, `src/main.tsx` |
| **PWA & Deploy** | Hash routing | **Done** | `src/utils/hashRouter.ts`, `src/App.tsx` (`#/...` routes + `hashchange` listener) |
| **PWA & Deploy** | Base path | **Done** | `vite.config.ts` (`REPO_NAME = 'newtons-desk'`, `BASE_PATH = '/newtons-desk/'`), `index.html` (`./` icon links) |
| **PWA & Deploy** | GitHub Actions workflow | **Done** | `.github/workflows/deploy.yml` (Note: currently uses `npm install --legacy-peer-deps` on Node 22 and `cancel-in-progress: true`) |
| **Responsive UI** | Desktop layout (sidebar, table, modal forms, two-column detail) | **Done** | `src/App.tsx` (240px sidebar + 480px detail panel), `src/screens/StudentsScreen.tsx` (sticky-header table), `src/screens/StudentFormScreen.tsx` & `src/screens/SettingsScreen.tsx` (`max-w-[560px]` modals), `src/screens/StudentDetailScreen.tsx` (`@2xl:grid-cols-2`), `src/screens/SettingsScreen.tsx` (2-column settings nav) |
| **Placeholders** | Collect tab, Reports tab, "Collected this month" | **Done** | `src/App.tsx` + `src/screens/PlaceholderScreen.tsx` (Collect/Reports), `src/screens/HomeScreen.tsx` ("Collected this month" shows Coming soon) |

---

## 2. PROBLEMS FOUND SO FAR

| Problem | Cause | Fix Applied | Fully Fixed? |
| --- | --- | --- | --- |
| **Offline writes and reads hanging** | Awaiting `batch.commit()` or `getDocs()` waits for server confirmation when offline. | `commitBatchNonBlocking` in `src/data/ops.ts` fires `batch.commit()` without awaiting; `isRollTakenInClass` uses `getDocsFromCache` when offline. | **Mostly Yes.** `createUserAccount` and `applyBalanceRecalculation` still `await batch.commit()`, which is expected because both require internet (`assertOnline()`), though a mid-flight network drop during `createUserAccount` could leave an Auth account without a Firestore profile. |
| **Firestore cache eviction** | Default Firestore cache is size-capped (~40 MB). | `src/firebase.ts` sets `persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: CACHE_SIZE_UNLIMITED })`. | **Yes.** |
| **Teacher query chunk limit of 10** | Older Firestore `in` query limit capped chunks at 10 IDs. | `chunkArray(..., 30)` used in `performInitialSync`, `subscribeClasses`, `subscribeStudents`, and `subscribeLedgerSyncWatchers` (`src/data/ops.ts`). | **Yes** for those queries. (See Section 3 regarding `subscribeStudentCharges`.) |
| **GitHub Pages sub-path 404s & broken PWA scope** | Project site runs at `/newtons-desk/` with no server-side SPA routing. | `vite.config.ts` sets `base: '/newtons-desk/'` and matching `manifest` `id`/`start_url`/`scope` with relative icon paths; `index.html` uses `./` icon paths; `src/utils/hashRouter.ts` + `src/App.tsx` handle `#/...` routes. | **Yes.** |
| **npm dependency conflict (`ERESOLVE`) & missing lockfile** | `vite@8.3.0` + `@vitejs/plugin-react@6.1.1` conflicted with `esbuild@^0.25.0`, and `package-lock.json` did not exist for `npm ci`. | `package.json` downgraded `vite` to `^7.3.8` and `@vitejs/plugin-react` to `^5.2.0`; `vite.config.ts` narrowed `apply: 'build' as const`; `package-lock.json` was regenerated. `npm install` and `npm run build` pass without flags. | **Yes.** (Note: `.github/workflows/deploy.yml` currently still runs `npm install --legacy-peer-deps` on Node 22.) |
| **`dev-dist/` generated files causing editor errors** | `vite-plugin-pwa` `devOptions: { enabled: true }` writes `dev-dist/sw.js` and `dev-dist/workbox-*.js`; `tsconfig.json` has `allowJs: true` and only excludes `["dist"]`, and `.gitignore` does not ignore `dev-dist/`. | None yet. `dev-dist/` is still present and unexcluded. | **No.** |
| **Firestore manual bootstrap field types** | Creating `users/{uid}` or `settings/appConfig` manually in Firebase Console with strings instead of `int64` / `boolean` / `timestamp` breaks rules and parsing. | App writes always coerce ints (`toIntMoney`), booleans, `SCHEMA_VERSION`, and `serverTimestamp()` (`src/data/ops.ts`). | **Fixed in app code**; manual Console setup still requires correct types. |
| **Silent failed background writes** | Non-blocking `batch.commit()` failures happen asynchronously when the device reconnects. | `commitBatchNonBlocking` forwards rejections via `subscribeWriteErrors` to `App.tsx`, displaying a red `dataError` banner. | **Partial.** Errors appear in `App.tsx`, but the banner has no dismiss button, does not identify which write failed/rolled back, and `createUserAccount` can still leave an orphaned Auth user if `batch.commit()` fails. |
| **Unused legacy component** | `src/components/OfflineIndicator.tsx` remained after `SyncStatusBar.tsx` was added. | None yet. | **No** (dead code, harmless). |
| **Firebase SDK Node engine warning** | `firebase@13.5.0` subpackages specify `node >= 24.12.0`. | None in workflow (uses `node-version: 22` in `.github/workflows/deploy.yml`). | **No** (produces `EBADENGINE` warnings during install, not fatal). |

---

## 3. RISKS AND BUGS

### Security Rules & Index Mismatches
- **`subscribeStudentCharges` missing `classId` filter (`src/data/ops.ts:732-742`)**: Queries `charges` using only `studentId` and `voided`. Because `firestore.rules` is not in the repo, I cannot verify the exact rules, but if teacher read rules require `classId in user.classIds` on `charges` queries, opening a student's detail view as a teacher will fail with `permission-denied` from Firestore server.
- **Extra `email` and `schemaVersion` fields**: `createUserAccount` writes `email` on `users/{uid}`, and `saveAppConfig` / `addAuditLogToBatch` write `schemaVersion: 1` on `settings/appConfig` and `auditLogs`. If external `firestore.rules` enforce strict `keys().hasOnly(...)` matching only the Data Contract v1 field list without `email` or `schemaVersion`, those writes will be rejected when synced.
- **Composite indexes**: `subscribeStudents` (`active` + `classId`), `subscribeStudentCharges` (`studentId` + `voided`), and `isRollTakenInClass` (`classId` + `active` + `roll`) require composite indexes in Firestore. If any index is missing, online queries will fail with `failed-precondition` (surfaced only as generic `errGeneric`).

### Direct Firestore Calls from UI
- **None found.** Every screen and component delegates Firebase Auth and Firestore operations to `src/data/ops.ts` (and `src/firebase.ts`).

### Bugs, Missing Error Handling, and State Edge Cases
- **Unhandled rejection in `clearOfflineData` (`src/screens/SettingsScreen.tsx:192-200`)**: `handleClearDataConfirm` has `try { await onClearData(); } finally { ... }` with no `catch` block. If `clearIndexedDbPersistence(db)` throws (for example, if another tab still holds an open connection), the dialog closes silently with an unhandled promise rejection and `window.location.reload()` never runs.
- **Orphaned Auth user in `createUserAccount` (`src/data/ops.ts:1141-1173`)**: Firebase Auth account creation runs before `await batch.commit()`. If the Firestore write fails (offline drop or permission denied), the Auth account already exists (`auth/email-already-in-use` on retry) with no `users/{uid}` profile.
- **Undismissable `dataError` banner (`src/App.tsx:645-652`)**: When a background write error or listener error sets `dataError`, there is no close button to clear the alert without reloading or re-triggering listeners.
- **Online duplicate-roll check reads cache first (`src/data/ops.ts:855-858`)**: `isRollTakenInClass` calls `getDocsFromCache(q)` even when online. If another admin just created a student with that roll and the local snapshot has not arrived yet, the check can miss the conflict.
- **`StudentDetailScreen` class lookup for teachers (`src/data/ops.ts:514`)**: `subscribeClasses` filters out inactive classes (`filter((c) => c.active)`) for teachers, so if a teacher's assigned student somehow belongs to an inactive class, the class name displays as `-`.
- **Teacher `classIds` updated while cached (`src/App.tsx:208-217`)**: `lastSyncedAt` is cached per UID (`fm_last_synced_<uid>`), not per `classIds` set. If an admin assigns a new class to a teacher, `InitialSyncScreen` will not re-run; live listeners fetch it while online, but if the teacher goes offline immediately, the new class data may not be cached yet.
- **Missing empty state check**: Every main list (`HomeScreen`, `StudentsScreen`, `StudentDetailScreen`, `SettingsScreen` classes) has an empty state; `SettingsScreen` users list has no empty state (low impact since the signed-in admin is always present).

### Hardcoded Strings Missing Bengali / English Labels
- `src/App.tsx` lines `584` and `788`: `aria-label="Sidebar Navigation"` and `aria-label="Bottom Navigation"` are hardcoded in English.
- `src/data/ops.ts` line `912`: `note: 'Opening dues'` is saved in English inside the Firestore `charges` document and displayed directly in `StudentDetailScreen` even when the UI language is Bengali.
- `src/data/ops.ts`: `auditLogs` `summary` strings are written in English (acceptable for logs, not localized).

### Offline Data Loss Risks
- **Signing out while offline with pending writes**: `logoutUser()` warns when `pendingCount > 0`, but once signed out offline, the user cannot sign back in without internet (`LoginScreen` requires online), and unauthenticated background retries against Firestore rules requiring `request.auth != null` will fail.
- **Clearing offline data (`clearOfflineData`)**: Permanently wipes IndexedDB including unsynced writes (protected by a confirmation dialog showing `pendingCount`).
- **Two-device offline conflicts**: Roll uniqueness cannot be guaranteed offline across two devices, and concurrent offline edits to the same student/class/config document use last-write-wins field updates.

### Performance Issues with Large Lists
- **Unbounded `onSnapshot` in `subscribeLedgerSyncWatchers` (`src/data/ops.ts:782-840`)**: Watches the **entire** `charges` and `payments` collections (or all teacher classes' charges/payments) solely to compute `hasPendingWrites`. Once monthly fee generation and payments scale into thousands of documents, every write will trigger `.filter(d => d.metadata.hasPendingWrites)` over all cached/fetched ledger documents.
- **Unbounded `performInitialSync` (`src/data/ops.ts:316`)**: Downloads the entire `charges`, `payments`, and `auditLogs` collections for admins on first login with no date/count cap.
- **Unvirtualized `StudentsScreen` (`src/screens/StudentsScreen.tsx`)**: Renders all matching students in DOM at once and filters synchronously on every keystroke without pagination or debouncing.

---

## 4. NOT IMPLEMENTED YET

| Roadmap Feature | Current State in Codebase |
| --- | --- |
| **Payments and receipts with WhatsApp share** | Not implemented (`PaymentDoc` type and `generateReceiptId` exist; Collect tab shows `PlaceholderScreen`). |
| **Monthly fee generation** | Not implemented (`generateMonthlyChargeId` helper exists in `src/data/ops.ts`; no generator logic or UI). |
| **Demand bill** | Not implemented. |
| **Full Statement** | Partial: `StudentDetailScreen.tsx` lists `charges` only (no payments, no running balance, no date filter/export/print). |
| **CSV import** | Not implemented. |
| **Excel / CSV export** | Not implemented. |
| **Backup and restore** | Not implemented. |
| **Teacher class log (`classLogs`) & teacher ledger (`teachers`, `teacherPayments`)** | Not implemented (only prefetched in `performInitialSync` for admin with `permission-denied` ignored; no types, writes, or UI). |
| **Dashboard charts** | Not implemented (`HomeScreen` shows 3 summary cards and class grid). |
| **Audit log screen** | Not implemented (`auditLogs` are written and prefetched, but there is no UI screen to view them). |
| **Discounts / waivers** | Not implemented (`'discount'` exists in `ChargeType` and translations, no action or form to create one). |
| **Month lock** | Not implemented (`lockedUntilMonth` exists in `AppConfigDoc` and is preserved in `saveAppConfig`, but no UI or write lock checks it). |
| **Student / parent view** | Not implemented (`App.tsx` shows `PlaceholderScreen` for `role === 'student'`). |

---

## 5. RECOMMENDED NEXT STEPS

1. **Exclude `dev-dist` in `tsconfig.json` and `.gitignore`, and delete unused `OfflineIndicator.tsx`** — stops editor TypeScript errors on generated dev service worker files and removes dead code.
2. **Audit `subscribeStudentCharges` (`classId` scope) and verify `firestore.rules` + composite indexes** — prevents teacher `permission-denied` and online `failed-precondition` errors before adding more ledger features.
3. **Fix error/sync rough edges (`clearOfflineData` `catch`, dismissible `dataError`, `isRollTakenInClass` server check when online)** — prevents silent failures and stale roll conflict checks.
4. **Add Forgot Password (`sendPasswordResetEmail`) on `LoginScreen`** — lets teachers and admins recover accounts without manual Firebase Console resets.
5. **Build the `Collect` tab (payments, `R-YYMMDD-XXXX` receipts, voiding, WhatsApp share)** — unlocks the app's primary daily fee-collection workflow while updating balances via `writeBatch` + `increment()`.
6. **Implement Monthly Fee Generation (`${studentId}_${YYYY-MM}`), Discounts/Waivers, and Month Lock enforcement** — enables automated recurring billing and protects closed months before ledger volume grows.
7. **Complete Student Statement (charges + payments + running balance), Demand Bill, and Reports tab (replacing "Collected this month" placeholder)** — gives full financial visibility per student and center-wide.
8. **Optimize `subscribeLedgerSyncWatchers`, `performInitialSync` (`auditLogs`), and `StudentsScreen` rendering** — avoids full-collection listener overhead and UI lag once hundreds of students and thousands of ledger records exist.
9. **Add CSV Import / Export, Backup & Restore, and Audit Log Viewer** — supports bulk onboarding, safe backups, and admin oversight.
10. **Build Teacher Class Log / Teacher Ledger, Dashboard Charts, and Student/Parent View** — completes the remaining secondary workflows once core fee billing and reporting are stable.
