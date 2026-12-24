# Radio96 Website TODO

- [x] Multi-page website, one theme, phone-first CSS (Sultan phone test pending)
- [x] Station list, search, favourites, player UI (0 live stations, placeholders labelled)
- [ ] Sign in with 96
- [x] Legal audio page (about.html)
- [ ] Sign in with 96 — design note in core/docs/96-one-login.md, real wiring pending
- [x] Podcast page (podcast.html) + episodes.json, honest empty state, 0 episodes (2026-12-24)
- [ ] First Kamran episode intake: real recording + per-episode broadcast consent recorded
- [x] Live page (live.html) + live.json, honest OFF AIR default, schedule empty state, 0 shows (2026-12-24)
- [ ] First live show: real HTTPS stream + schedule + Kamran per-show consent recorded
- [x] Live chat panel: closed OFF AIR, opens only ON AIR with backend configured, ephemeral, no fake messages (2026-12-24)
- [x] Chat client protocol matched to relay (typed frames, delete/error/system, display name required); chat still ships closed, backendUrl null (2026-12-24)
- [ ] Chat backend deploy (chat-relay/ built, NOT deployed) + backendUrl in live.json with first real on-air show
- [ ] Caster.fm Free widget embed after signup; first schedule + Kamran per-show consent
- [x] Library page (library.html) + library.json, search + All/Audio/PDF filter, read/listen, device-local progress, honest empty state, 0 books (2026-12-24)
- [x] Caster.fm embed player on live.html (station radio96.ismyradio.com, off air honest); theme check allows only this external script (2026-12-24)
- [ ] Backend-operated settings (core/backend-operations.md): backend serves live/library/episodes/stations state, website display only; static JSON is fallback only
- [ ] Library catalogue from Google Drive via backend (core/library-backend.md); first Kamran book intake + consent
- [x] Website wired to live backend (2026-12-24): live.html/app.js read GET /state on load + 30s poll (paused when tab hidden), OFF AIR/ON AIR badge + schedule announcement + listener count/limit 399, chat opens only when backend chatOpen (WS /room, display name, room-full polite message), library reads backend books first with library.json cached fallback, backend unreachable = fail-closed OFF AIR/chat closed. Local only, push pending (Noor). First real show/book/phone test still pending.
