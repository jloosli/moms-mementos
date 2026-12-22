# All Estate data goes through one EstateData handle

In the browser app, every read, watch and write of one Estate's data goes through a single `EstateData` handle, built by `estateData({db, storage, functions}, estateId)` and provided to React by a context from the Estate layout (`useEstateData()`). The handle owns every `estates/...` path (in one file), every doc parser, and the Cloud Function calls about Members, grouped by concept (`items`, `interests`, `members`, `invites`, `familyGroups`, `categories`, `locations`, `distribution`, plus the Estate doc's own `watch` and `saveSettings`). We chose this over the earlier mix of parameter objects (`EstateRef`, `ItemStore`), hooks importing the global `db`, and raw paths in pages, because callers had to know which of four ways in each function used, parsers sat apart from writes, and the live subscriptions couldn't be tested; with the database injected, the same handle runs on the app's Firebase instances in production and on the emulator in tests.

## Consequences

- Only `src/lib/firebase.ts`, the handle's factory and the app-wide contexts may import `db`, `storage` or `functions`; pages and components never import `firebase/firestore`. ESLint `no-restricted-imports` enforces this.
- Live reads are framework-free watchers (`watch(onChange, onError) => unsubscribe`); React hooks are thin adapters over them.
- The handle is scoped to one Estate, not to the signed-in person: "mine" methods take `uid`.
- Out of scope: the cross-Estate "my Estates" lookup (it reuses the handle's Estate-doc parser but lives outside it), and Admin-SDK code in Cloud Functions and Operator scripts (see #67).
