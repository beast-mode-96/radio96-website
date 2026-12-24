"use strict";
/* Radio96 shared app: station list, podcast episodes, search, device-local favourites, player.
   Customer data sealed: favourites live only in this browser (localStorage).
   Nothing about listening is sent to any server by this code. */
const FAV_KEY = "radio96.favourites.v1";
let stations = [];
let currentId = null;

function favourites() {
  try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); }
  catch { return new Set(); }
}
function saveFavourites(set) { localStorage.setItem(FAV_KEY, JSON.stringify([...set])); }
function isLive(s) { return s.status === "live" && typeof s.streamUrl === "string" && s.streamUrl.startsWith("https://") && s.licenceProof; }

function stationCard(s) {
  const favs = favourites();
  const card = document.createElement("article");
  card.className = "card station";
  const live = isLive(s);
  card.innerHTML = "";
  const h = document.createElement("h3"); h.textContent = s.name; card.appendChild(h);
  const meta = document.createElement("p"); meta.className = "meta";
  meta.textContent = [s.genre, s.language, s.country].filter(Boolean).join(" · ");
  card.appendChild(meta);
  const tag = document.createElement("span");
  tag.className = live ? "tag" : "tag tag-wait";
  tag.textContent = live ? "Licensed" : "Awaiting licence proof";
  card.appendChild(tag);
  const row = document.createElement("div"); row.className = "row";
  const play = document.createElement("button");
  play.className = "btn"; play.type = "button";
  if (live) { play.textContent = "Play"; play.addEventListener("click", () => playStation(s)); }
  else { play.textContent = "Not playable yet"; play.disabled = true; play.title = "No verified legal stream yet"; }
  const fav = document.createElement("button");
  fav.className = "btn btn-ghost"; fav.type = "button";
  const paint = () => { fav.textContent = favourites().has(s.id) ? "★ Favourite" : "☆ Favourite"; };
  paint();
  fav.addEventListener("click", () => {
    const set = favourites();
    if (set.has(s.id)) set.delete(s.id); else set.add(s.id);
    saveFavourites(set); paint();
    if (document.body.dataset.page === "favourites") renderList();
  });
  row.append(play, fav); card.appendChild(row);
  return card;
}

function renderList() {
  const host = document.getElementById("station-list");
  if (!host) return;
  const q = (document.getElementById("search")?.value || "").trim().toLowerCase();
  let list = stations;
  if (document.body.dataset.page === "favourites") {
    const favs = favourites();
    list = list.filter(s => favs.has(s.id));
  }
  if (q) list = list.filter(s => [s.name, s.genre, s.language, s.country].join(" ").toLowerCase().includes(q));
  host.innerHTML = "";
  if (!list.length) {
    const empty = document.createElement("div"); empty.className = "empty";
    empty.textContent = document.body.dataset.page === "favourites"
      ? "No favourites yet. Tap ☆ Favourite on any station — it stays on this device only."
      : "No stations match. Legal stations appear here only after licence proof is verified.";
    host.appendChild(empty); return;
  }
  const grid = document.createElement("div"); grid.className = "grid";
  list.forEach(s => grid.appendChild(stationCard(s)));
  host.appendChild(grid);
}

function playStation(s) {
  const audio = document.getElementById("audio");
  const now = document.getElementById("now-title");
  const state = document.getElementById("now-state");
  const toggle = document.getElementById("toggle");
  if (!audio || !isLive(s)) return;
  currentId = s.id;
  audio.src = s.streamUrl;
  now.textContent = s.name;
  state.textContent = "Loading…";
  toggle.disabled = false;
  audio.play().then(() => { state.textContent = "Playing"; toggle.textContent = "Pause"; })
    .catch(() => { state.textContent = "Stream failed to start"; toggle.textContent = "Play"; });
}

function wirePlayer() {
  const audio = document.getElementById("audio");
  const toggle = document.getElementById("toggle");
  const volume = document.getElementById("volume");
  const state = document.getElementById("now-state");
  if (!audio) return;
  toggle.addEventListener("click", () => {
    if (!currentId) return;
    if (audio.paused) audio.play().then(() => { toggle.textContent = "Pause"; state.textContent = "Playing"; }).catch(() => { state.textContent = "Stream failed to start"; });
    else { audio.pause(); toggle.textContent = "Play"; state.textContent = "Paused"; }
  });
  volume.addEventListener("input", () => { audio.volume = Number(volume.value); });
  audio.addEventListener("error", () => { if (currentId) state.textContent = "Stream error"; });
}


/* Podcast: Kamran's Urdu podcast, his real voice only. An episode is playable
   only when published with recorded broadcast consent — same gate as core. */
function isPlayableEpisode(e) {
  return e.status === "published" && typeof e.audioFile === "string" && e.audioFile.length > 0
    && e.consent && e.consent.date && e.consent.scope && e.voiceType === "real";
}
function episodeCard(e) {
  const card = document.createElement("article");
  card.className = "card station";
  const h = document.createElement("h3"); h.textContent = e.title; card.appendChild(h);
  const meta = document.createElement("p"); meta.className = "meta";
  const mins = e.durationSeconds ? Math.round(e.durationSeconds / 60) + " min" : "";
  meta.textContent = [e.date, mins, "Urdu"].filter(Boolean).join(" · ");
  card.appendChild(meta);
  if (e.description) { const d = document.createElement("p"); d.textContent = e.description; card.appendChild(d); }
  const row = document.createElement("div"); row.className = "row";
  const play = document.createElement("button");
  play.className = "btn"; play.type = "button";
  if (isPlayableEpisode(e)) {
    play.textContent = "Play episode";
    play.addEventListener("click", () => playAudio(e.audioFile, e.title));
  } else { play.textContent = "Not published yet"; play.disabled = true; }
  row.appendChild(play); card.appendChild(row);
  return card;
}
async function renderEpisodes() {
  const host = document.getElementById("episode-list");
  if (!host) return;
  let episodes = [];
  try {
    const res = await fetch("episodes.json", { cache: "no-store" });
    if (!res.ok) throw new Error("episodes load failed");
    episodes = (await res.json()).episodes || [];
  } catch {
    host.innerHTML = '<div class="empty">Episode list could not be loaded. Nothing is faked in its place.</div>';
    return;
  }
  const published = episodes.filter(isPlayableEpisode);
  host.innerHTML = "";
  if (!published.length) {
    const empty = document.createElement("div"); empty.className = "empty";
    empty.textContent = "First episode coming soon. Kamran is recording it himself — it will appear here once his broadcast consent for the episode is recorded.";
    host.appendChild(empty); return;
  }
  const grid = document.createElement("div"); grid.className = "grid";
  published.forEach(e => grid.appendChild(episodeCard(e)));
  host.appendChild(grid);
}
function playAudio(src, title, opts) {
  const audio = document.getElementById("audio");
  const now = document.getElementById("now-title");
  const state = document.getElementById("now-state");
  const toggle = document.getElementById("toggle");
  if (!audio) return;
  currentId = title;
  audio.src = src;
  now.textContent = title;
  state.textContent = "Loading…";
  toggle.disabled = false;
  if (opts && opts.startAt > 0) {
    audio.addEventListener("loadedmetadata", function seekOnce() {
      audio.removeEventListener("loadedmetadata", seekOnce);
      if (audio.duration && opts.startAt < audio.duration - 5) audio.currentTime = opts.startAt;
    });
  }
  if (opts && opts.onTime) {
    audio.ontimeupdate = () => { if (currentId === title) opts.onTime(audio.currentTime); };
  } else audio.ontimeupdate = null;
  audio.play().then(() => { state.textContent = "Playing"; toggle.textContent = "Pause"; })
    .catch(() => { state.textContent = "Audio failed to start"; toggle.textContent = "Play"; });
}

/* Backend: radio + all settings operate from the Radio96 backend
   (core/backend-operations.md); this website is display only.
   GET /state is the single source for on-air, schedule, chat open/close,
   listener limit and the library catalogue. Fail-closed: if the backend
   is unreachable the page shows OFF AIR, chat closed, and the library
   falls back to the cached library.json — never a fake live state. */
const BACKEND_URL = "https://radio96-backend.sultanramzanrana.workers.dev";
const BACKEND_POLL_MS = 30000;
async function fetchBackendState() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(BACKEND_URL + "/state", { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) throw new Error("backend state failed");
    const data = await res.json();
    if (!data || data.ok !== true) throw new Error("backend state invalid");
    return data;
  } finally { clearTimeout(timer); }
}
function pollBackend(fn) {
  fn();
  setInterval(() => { if (!document.hidden) fn(); }, BACKEND_POLL_MS);
}

/* Live: Kamran runs his Urdu podcast live online himself, real voice only.
   ON AIR is shown only when the backend says so AND the show passes the
   same gate as core: Kamran, real voice, schedule, HTTPS stream or
   station page. Anything else is OFF AIR, no invented date. */
function backendOnAir(state) {
  const show = state && state.show;
  const sched = state && state.schedule;
  return Boolean(state && state.onAir && show && sched
    && show.host === "Muhammad Kamran" && show.voiceType === "real"
    && sched.startsAt && sched.endsAt
    && ((typeof show.streamUrl === "string" && show.streamUrl.startsWith("https://"))
      || (typeof show.stationPage === "string" && show.stationPage.startsWith("https://"))));
}
function fmtWhen(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
/* Live chat: opens only while the backend says chatOpen (which can never
   be true off air). WS /room, typed JSON frames, zero storage server-side;
   this client stores nothing and never loads history. Display name only;
   96 login stays in the background, never a gate. Listener limit is
   enforced by the backend; a full room gets a polite message here. */
let chatSocket = null;
let chatWired = false;
let chatOpenNow = false;
function setChatClosed(message) {
  chatOpenNow = false;
  const state = document.getElementById("chat-state");
  const nameInput = document.getElementById("chat-name");
  const textInput = document.getElementById("chat-text");
  const send = document.getElementById("chat-send");
  const empty = document.getElementById("chat-empty");
  if (state) { state.textContent = "Chat closed"; state.className = "tag tag-off"; }
  if (empty && !document.querySelector(".chat-msg")) empty.textContent = message;
  [nameInput, textInput].forEach(el => { if (el) el.disabled = true; });
  if (send) { send.disabled = true; send.textContent = "Chat closed"; }
  if (chatSocket) { const ws = chatSocket; chatSocket = null; try { ws.close(); } catch { /* already closed */ } }
}
function addChatMessage(name, text, id) {
  const host = document.getElementById("chat-messages");
  if (!host) return;
  document.getElementById("chat-empty")?.remove();
  const row = document.createElement("div"); row.className = "chat-msg";
  if (id) row.dataset.chatId = id;
  const b = document.createElement("b"); b.textContent = String(name || "Listener").slice(0, 30);
  const span = document.createElement("span"); span.textContent = " " + String(text || "").slice(0, 300);
  const hide = document.createElement("button");
  hide.className = "btn btn-ghost"; hide.type = "button"; hide.textContent = "Hide";
  hide.title = "Hide this message on your device";
  hide.addEventListener("click", () => row.remove());
  row.append(b, span, hide);
  host.appendChild(row);
  while (host.children.length > 100) host.firstChild.remove();
  host.scrollTop = host.scrollHeight;
}
function wireChatSubmit() {
  if (chatWired) return;
  chatWired = true;
  const nameInput = document.getElementById("chat-name");
  const textInput = document.getElementById("chat-text");
  const send = document.getElementById("chat-send");
  const submit = () => {
    const name = (nameInput.value || "").trim().slice(0, 30);
    const text = (textInput.value || "").trim().slice(0, 300);
    if (!name) { nameInput.focus(); nameInput.placeholder = "Add a display name to chat"; return; }
    if (!text || !chatSocket || chatSocket.readyState !== WebSocket.OPEN) return;
    chatSocket.send(JSON.stringify({ type: "chat", name, text }));
    textInput.value = "";
  };
  send.addEventListener("click", submit);
  textInput.addEventListener("keydown", ev => { if (ev.key === "Enter") submit(); });
}
function openChat(state) {
  const tag = document.getElementById("chat-state");
  const nameInput = document.getElementById("chat-name");
  const textInput = document.getElementById("chat-text");
  const send = document.getElementById("chat-send");
  const empty = document.getElementById("chat-empty");
  if (!tag || !send) return;
  const limit = Number(state.maxListeners) || 399;
  const inChat = Number(state.listenersInChat) || 0;
  if (!chatSocket && inChat >= limit) {
    setChatClosed("The live room is full right now (" + limit + " listeners). Please try again shortly — listening on the station player above still works.");
    tag.textContent = "Room full";
    return;
  }
  chatOpenNow = true;
  tag.textContent = "Chat open — live";
  tag.className = "tag tag-live";
  if (empty && !document.querySelector(".chat-msg")) {
    empty.textContent = "Chat is open. Messages are ephemeral and not stored. Respectful language only, no offers, no spam — the host can mute or remove anyone.";
  }
  [nameInput, textInput].forEach(el => { if (el) el.disabled = false; });
  send.disabled = false; send.textContent = "Send";
  wireChatSubmit();
  if (chatSocket) return;
  let opened = false;
  try { chatSocket = new WebSocket(BACKEND_URL.replace("https://", "wss://") + "/room"); }
  catch { setChatClosed("Chat is unavailable right now. It will reopen here when the connection is back."); return; }
  /* Relay protocol (backend/src/relay-logic.js): typed JSON frames.
     chat {id,name,text} · system {text} · error {code,text} ·
     delete {id} removes the row everywhere · room-closed ends the show. */
  chatSocket.addEventListener("open", () => { opened = true; });
  chatSocket.addEventListener("message", ev => {
    try {
      const m = JSON.parse(ev.data);
      if (!m) return;
      if (m.type === "chat" && m.text) addChatMessage(m.name, m.text, m.id);
      else if (m.type === "system" && m.text) addChatMessage("Radio96", m.text);
      else if (m.type === "error" && m.text) addChatMessage("Radio96", m.text);
      else if (m.type === "delete" && m.id) document.querySelector(`[data-chat-id="${CSS.escape(m.id)}"]`)?.remove();
      else if (m.type === "room-closed") setChatClosed("Chat closed — Kamran is off air. Chat opens again when he is live.");
    } catch { /* ignore non-JSON frames */ }
  });
  chatSocket.addEventListener("close", () => {
    const wasOpen = opened;
    chatSocket = null;
    if (chatOpenNow) {
      /* Handshake refused (room full / chat just closed) or dropped:
         stay polite and closed; the 30s state poll retries if still open. */
      setChatClosed(wasOpen
        ? "Chat connection closed. If Kamran is still live it will reopen here shortly."
        : "The live room is full or chat just closed. Please try again shortly.");
    }
  });
}
function renderLiveState(state, reachable) {
  const stateHost = document.getElementById("live-state");
  const schedHost = document.getElementById("live-schedule");
  const listenersEl = document.getElementById("chat-listeners");
  if (!stateHost && !schedHost) return;
  const onAir = reachable && backendOnAir(state);
  const sched = reachable ? state.schedule : null;
  const limit = reachable && Number(state.maxListeners) ? Number(state.maxListeners) : 399;
  const inChat = reachable ? (Number(state.listenersInChat) || 0) : 0;
  if (listenersEl) {
    listenersEl.textContent = reachable
      ? inChat + " in chat now · listener limit " + limit
      : "Listener limit " + limit + " · live count unavailable while the backend is unreachable";
  }
  if (reachable && state.chatOpen && onAir) openChat(state);
  else setChatClosed(!reachable
    ? "Chat is closed — the backend is unreachable right now, so nothing is shown as live."
    : "Chat opens when Kamran is live.");
  if (stateHost) {
    stateHost.innerHTML = "";
    const card = document.createElement("article");
    card.className = "card station live-state";
    const tag = document.createElement("span");
    tag.className = onAir ? "tag tag-live" : "tag tag-off";
    tag.textContent = onAir ? "● ON AIR" : "OFF AIR";
    card.appendChild(tag);
    const h = document.createElement("h3");
    h.textContent = onAir ? (sched.title || "Kamran Live") : "Kamran is not live right now";
    card.appendChild(h);
    const meta = document.createElement("p"); meta.className = "meta";
    if (onAir) {
      meta.textContent = ["Muhammad Kamran", "Urdu", "live until " + fmtWhen(sched.endsAt),
        inChat + " in chat · limit " + limit].filter(Boolean).join(" · ");
      card.appendChild(meta);
      const row = document.createElement("div"); row.className = "row";
      if (state.show.streamUrl) {
        const play = document.createElement("button");
        play.className = "btn"; play.type = "button"; play.textContent = "Listen live";
        play.addEventListener("click", () => playAudio(state.show.streamUrl, (sched.title || "Kamran Live") + " (live)"));
        row.appendChild(play);
      } else {
        const note = document.createElement("p"); note.className = "meta";
        note.textContent = "Listen on the station player below.";
        row.appendChild(note);
      }
      card.appendChild(row);
    } else if (!reachable) {
      meta.textContent = "The live backend is unreachable right now, so Radio96 shows OFF AIR and chat stays closed — nothing is faked in its place.";
      card.appendChild(meta);
    } else {
      meta.textContent = sched && sched.startsAt
        ? "Next show: " + (sched.title || "Kamran Live") + " — " + fmtWhen(sched.startsAt)
          + (sched.timezone ? " (" + sched.timezone + ")" : "")
        : "Next show time will be announced here once the schedule is set.";
      card.appendChild(meta);
    }
    stateHost.appendChild(card);
  }
  if (schedHost) {
    schedHost.innerHTML = "";
    if (!reachable) {
      const empty = document.createElement("div"); empty.className = "empty";
      empty.textContent = "Schedule unavailable while the backend is unreachable.";
      schedHost.appendChild(empty);
    } else if (!sched || !sched.startsAt) {
      const empty = document.createElement("div"); empty.className = "empty";
      empty.textContent = "Schedule coming soon. Live show times will appear here once Kamran's schedule is set — no date is shown until it is real.";
      schedHost.appendChild(empty);
    } else {
      const grid = document.createElement("div"); grid.className = "grid";
      const card = document.createElement("article"); card.className = "card station";
      const h = document.createElement("h3"); h.textContent = sched.title || "Kamran Live"; card.appendChild(h);
      const meta = document.createElement("p"); meta.className = "meta";
      meta.textContent = [fmtWhen(sched.startsAt), sched.endsAt ? "to " + fmtWhen(sched.endsAt) : "",
        sched.timezone || "", "Urdu"].filter(Boolean).join(" · ");
      card.appendChild(meta);
      const tag = document.createElement("span");
      tag.className = onAir ? "tag tag-live" : "tag";
      tag.textContent = onAir ? "● ON AIR" : "Scheduled";
      card.appendChild(tag);
      grid.appendChild(card);
      schedHost.appendChild(grid);
    }
  }
}
function renderLive() {
  if (!document.getElementById("live-state") && !document.getElementById("live-schedule")) return;
  pollBackend(async () => {
    try { renderLiveState(await fetchBackendState(), true); }
    catch { renderLiveState(null, false); }
  });
}


/* Library: Kamran's audio books + PDF books archive. Display only — the
   catalogue is operated from the backend (core/backend-operations.md);
   library.json here is the bootstrap/fallback copy of the backend-served
   catalogue. A book shows only when published with licence basis + proof
   on record (same gate as core/validate_library.py); audio means
   Kamran's real voice. Reading/listening progress is device-local only:
   nothing about what you read or hear is sent to any server. */
const LIB_KEY = "radio96.library.v1";
let books = [];
let libraryFilter = "all";
function libraryProgress() {
  try { return JSON.parse(localStorage.getItem(LIB_KEY) || "{}"); }
  catch { return {}; }
}
function saveLibraryProgress(bookId, patch) {
  const all = libraryProgress();
  all[bookId] = Object.assign({}, all[bookId], patch, { updatedAt: new Date().toISOString() });
  localStorage.setItem(LIB_KEY, JSON.stringify(all));
}
function isPublishedBook(b) {
  const chapters = Array.isArray(b.audioChapters) ? b.audioChapters : [];
  const hasPdf = typeof b.pdfUrl === "string" && b.pdfUrl.startsWith("https://");
  const hasAudio = chapters.length > 0 && b.voiceType === "real"
    && chapters.every(c => c && typeof c.audioUrl === "string" && c.audioUrl.startsWith("https://"));
  return b.status === "published" && b.licence && b.licence.basis && b.licence.proof
    && (hasPdf || hasAudio);
}
function fmtDuration(sec) {
  if (!sec) return "";
  const m = Math.round(sec / 60);
  return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + " min";
}
function bookCard(b) {
  const chapters = Array.isArray(b.audioChapters) ? b.audioChapters : [];
  const progress = libraryProgress()[b.id] || {};
  const card = document.createElement("article");
  card.className = "card station";
  if (typeof b.coverUrl === "string" && b.coverUrl.startsWith("https://")) {
    const img = document.createElement("img");
    img.className = "book-cover"; img.src = b.coverUrl; img.alt = b.title + " cover"; img.loading = "lazy";
    card.appendChild(img);
  }
  const h = document.createElement("h3"); h.textContent = b.title; card.appendChild(h);
  const meta = document.createElement("p"); meta.className = "meta";
  const totalSec = chapters.reduce((sum, c) => sum + (c.durationSec || 0), 0);
  meta.textContent = [b.author, b.language,
    chapters.length ? chapters.length + " audio chapter" + (chapters.length > 1 ? "s" : "") : "",
    totalSec ? fmtDuration(totalSec) : "",
    b.pdfUrl ? "PDF" : ""].filter(Boolean).join(" · ");
  card.appendChild(meta);
  if (b.description) { const d = document.createElement("p"); d.textContent = b.description; card.appendChild(d); }
  const tag = document.createElement("span"); tag.className = "tag";
  tag.textContent = b.licence.basis === "kamran-own" ? "Kamran's own book" : "Licensed";
  card.appendChild(tag);
  if (progress.chapterIndex != null || progress.pdfOpenedAt) {
    const note = document.createElement("p"); note.className = "progress-note";
    const bits = [];
    if (progress.pdfOpenedAt) bits.push("Reading started on this device");
    if (progress.chapterIndex != null && chapters[progress.chapterIndex]) {
      bits.push("Listening: " + chapters[progress.chapterIndex].title
        + (progress.positionSec > 30 ? " at " + fmtDuration(progress.positionSec) : ""));
    }
    note.textContent = bits.join(" · ");
    card.appendChild(note);
  }
  const row = document.createElement("div"); row.className = "row";
  if (b.pdfUrl) {
    const read = document.createElement("a");
    read.className = "btn"; read.href = b.pdfUrl; read.target = "_blank"; read.rel = "noopener";
    read.textContent = progress.pdfOpenedAt ? "Continue reading (PDF)" : "Read PDF";
    read.addEventListener("click", () => saveLibraryProgress(b.id, { pdfOpenedAt: new Date().toISOString() }));
    row.appendChild(read);
  }
  if (chapters.length) {
    const listen = document.createElement("button");
    listen.className = "btn"; listen.type = "button";
    const resumeIdx = Math.min(progress.chapterIndex || 0, chapters.length - 1);
    listen.textContent = progress.chapterIndex != null ? "Continue listening" : "Listen";
    listen.addEventListener("click", () => playChapter(b, resumeIdx));
    row.appendChild(listen);
  }
  card.appendChild(row);
  if (chapters.length > 1) {
    const list = document.createElement("div"); list.className = "chapter-list";
    chapters.forEach((c, idx) => {
      const btn = document.createElement("button");
      btn.className = "btn btn-ghost"; btn.type = "button";
      btn.textContent = "▶ " + c.title + (c.durationSec ? " · " + fmtDuration(c.durationSec) : "");
      btn.addEventListener("click", () => playChapter(b, idx));
      list.appendChild(btn);
    });
    card.appendChild(list);
  }
  return card;
}
function playChapter(book, idx) {
  const chapter = book.audioChapters[idx];
  if (!chapter) return;
  const progress = libraryProgress()[book.id] || {};
  const startAt = progress.chapterIndex === idx ? (progress.positionSec || 0) : 0;
  saveLibraryProgress(book.id, { chapterIndex: idx, positionSec: startAt });
  let lastSaved = 0;
  playAudio(chapter.audioUrl, book.title + " — " + chapter.title, {
    startAt,
    onTime: sec => {
      if (Math.abs(sec - lastSaved) >= 10) {
        lastSaved = sec;
        saveLibraryProgress(book.id, { chapterIndex: idx, positionSec: Math.floor(sec) });
      }
    },
  });
}
function renderBooks() {
  const host = document.getElementById("book-list");
  if (!host) return;
  const q = (document.getElementById("library-search")?.value || "").trim().toLowerCase();
  let list = books.filter(isPublishedBook);
  if (libraryFilter === "audio") list = list.filter(b => (b.audioChapters || []).length > 0);
  if (libraryFilter === "pdf") list = list.filter(b => b.pdfUrl);
  if (q) list = list.filter(b => [b.title, b.author, b.language].join(" ").toLowerCase().includes(q));
  host.innerHTML = "";
  if (!list.length) {
    const empty = document.createElement("div"); empty.className = "empty";
    empty.textContent = books.filter(isPublishedBook).length
      ? "No books match. Try another search or filter."
      : "The library is empty for now. Kamran's audio books and PDF books will appear here once each book's licence or consent is recorded — nothing is listed before it is cleared.";
    host.appendChild(empty); return;
  }
  const grid = document.createElement("div"); grid.className = "grid";
  list.forEach(b => grid.appendChild(bookCard(b)));
  host.appendChild(grid);
}
async function renderLibrary() {
  const host = document.getElementById("book-list");
  if (!host) return;
  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      libraryFilter = btn.dataset.filter;
      document.querySelectorAll(".filter-btn").forEach(x =>
        x.setAttribute("aria-pressed", x === btn ? "true" : "false"));
      renderBooks();
    });
  });
  const search = document.getElementById("library-search");
  if (search) search.addEventListener("input", renderBooks);
  const sourceEl = document.getElementById("library-source");
  let lastKey = null;
  const applyBooks = (list, sourceText) => {
    const key = JSON.stringify(list);
    if (sourceEl) sourceEl.textContent = sourceText;
    if (key === lastKey) return;
    lastKey = key;
    books = list;
    renderBooks();
  };
  pollBackend(async () => {
    try {
      const state = await fetchBackendState();
      const list = state.library && Array.isArray(state.library.books) ? state.library.books : [];
      applyBooks(list, "Catalogue served by the Radio96 backend.");
    } catch {
      try {
        const res = await fetch("library.json", { cache: "no-store" });
        if (!res.ok) throw new Error("library load failed");
        applyBooks((await res.json()).books || [],
          "Backend unreachable — showing the cached catalogue. Nothing is faked in its place.");
      } catch {
        if (lastKey === null) {
          host.innerHTML = '<div class="empty">The library catalogue could not be loaded. Nothing is faked in its place.</div>';
        }
      }
    }
  });
}

async function init() {
  wirePlayer();
  const search = document.getElementById("search");
  if (search) search.addEventListener("input", renderList);
  renderEpisodes();
  renderLive();
  renderLibrary();
  if (!document.getElementById("station-list")) return;
  try {
    const res = await fetch("stations.json", { cache: "no-store" });
    if (!res.ok) throw new Error("stations load failed");
    stations = (await res.json()).stations || [];
  } catch {
    stations = [];
    const host = document.getElementById("station-list");
    host.innerHTML = '<div class="empty">Station list could not be loaded. Nothing is faked in its place.</div>';
    return;
  }
  renderList();
}
document.addEventListener("DOMContentLoaded", init);
