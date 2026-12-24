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

/* Live: Kamran runs his Urdu podcast live online himself, real voice only.
   ON AIR is shown only for a show that passes the same gate as core:
   on-air status + HTTPS stream + schedule + recorded consent. Anything
   else is OFF AIR, with no play button and no invented date. */
function isOnAirShow(s) {
  return s.status === "on-air" && s.host === "Muhammad Kamran" && s.voiceType === "real"
    && typeof s.streamUrl === "string" && s.streamUrl.startsWith("https://")
    && s.scheduledStart && s.scheduledEnd
    && s.consent && s.consent.date && s.consent.scope;
}
function fmtWhen(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
/* Live chat: opens only while Kamran is ON AIR and a chat backend is
   configured in live.json. Ships with no backend, so it stays closed
   honestly — no fake messages, no dead send button. Messages are
   ephemeral: this client stores nothing, history is never loaded.
   Display name only; 96 login stays in the background and is never a
   gate to listen or chat. Host moderation (mute/remove) is enforced
   by the backend; every listener can also hide a message locally. */
let chatSocket = null;
function chatIsOpen(onAir, chat) {
  return Boolean(onAir) && chat && chat.enabled === true
    && typeof chat.backendUrl === "string"
    && (chat.backendUrl.startsWith("wss://") || chat.backendUrl.startsWith("https://"));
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
function wireChat(onAir, chat) {
  const state = document.getElementById("chat-state");
  const nameInput = document.getElementById("chat-name");
  const textInput = document.getElementById("chat-text");
  const send = document.getElementById("chat-send");
  const empty = document.getElementById("chat-empty");
  if (!state || !send) return;
  if (!chatIsOpen(onAir, chat)) {
    state.textContent = "Chat closed";
    state.className = "tag tag-off";
    if (empty) empty.textContent = onAir
      ? "Chat is not set up yet. It opens here once the chat service is configured — nothing is faked in its place."
      : "Chat opens when Kamran is live.";
    [nameInput, textInput].forEach(el => { if (el) el.disabled = true; });
    send.disabled = true; send.textContent = "Chat closed";
    return;
  }
  state.textContent = "Chat open — live";
  state.className = "tag tag-live";
  if (empty) empty.textContent = "Chat is open. Messages are ephemeral and not stored. Respectful language only, no offers, no spam — the host can mute or remove anyone.";
  [nameInput, textInput].forEach(el => { if (el) el.disabled = false; });
  send.disabled = false; send.textContent = "Send";
  if (chatSocket) return;
  try { chatSocket = new WebSocket(chat.backendUrl); }
  catch { state.textContent = "Chat unavailable"; send.disabled = true; send.textContent = "Chat closed"; return; }
  /* Relay protocol (chat-relay/src/relay-logic.js): typed JSON frames.
     chat {id,name,text} · system {text} · error {code,text} ·
     delete {id} removes the row everywhere · room-closed ends the show. */
  chatSocket.addEventListener("message", ev => {
    try {
      const m = JSON.parse(ev.data);
      if (!m) return;
      if (m.type === "chat" && m.text) addChatMessage(m.name, m.text, m.id);
      else if (m.type === "system" && m.text) addChatMessage("Radio96", m.text);
      else if (m.type === "error" && m.text) addChatMessage("Radio96", m.text);
      else if (m.type === "delete" && m.id) document.querySelector(`[data-chat-id="${CSS.escape(m.id)}"]`)?.remove();
      else if (m.type === "room-closed") chatSocket.close();
    } catch { /* ignore non-JSON frames */ }
  });
  chatSocket.addEventListener("close", () => {
    chatSocket = null;
    state.textContent = "Chat closed"; state.className = "tag tag-off";
    send.disabled = true; send.textContent = "Chat closed";
    [nameInput, textInput].forEach(el => { if (el) el.disabled = true; });
  });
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

async function renderLive() {
  const stateHost = document.getElementById("live-state");
  const schedHost = document.getElementById("live-schedule");
  if (!stateHost && !schedHost) return;
  let shows = [];
  let chat = null;
  try {
    const res = await fetch("live.json", { cache: "no-store" });
    if (!res.ok) throw new Error("live load failed");
    const data = await res.json();
    shows = data.shows || [];
    chat = data.chat || null;
  } catch {
    if (stateHost) stateHost.innerHTML = '<div class="empty">OFF AIR — the live schedule could not be loaded. Nothing is faked in its place.</div>';
    if (schedHost) schedHost.innerHTML = '<div class="empty">Schedule could not be loaded.</div>';
    return;
  }
  const onAir = shows.find(isOnAirShow);
  wireChat(onAir, chat);
  const upcoming = shows
    .filter(s => s.status === "scheduled" && s.scheduledStart && new Date(s.scheduledStart) > new Date())
    .sort((a, b) => new Date(a.scheduledStart) - new Date(b.scheduledStart));
  if (stateHost) {
    stateHost.innerHTML = "";
    const card = document.createElement("article");
    card.className = "card station live-state";
    const tag = document.createElement("span");
    tag.className = onAir ? "tag tag-live" : "tag tag-off";
    tag.textContent = onAir ? "● ON AIR" : "OFF AIR";
    card.appendChild(tag);
    const h = document.createElement("h3");
    h.textContent = onAir ? onAir.title : "Kamran is not live right now";
    card.appendChild(h);
    const meta = document.createElement("p"); meta.className = "meta";
    if (onAir) {
      meta.textContent = ["Muhammad Kamran", "Urdu", "live until " + fmtWhen(onAir.scheduledEnd)].filter(Boolean).join(" · ");
      card.appendChild(meta);
      if (onAir.description) { const d = document.createElement("p"); d.textContent = onAir.description; card.appendChild(d); }
      const row = document.createElement("div"); row.className = "row";
      const play = document.createElement("button");
      play.className = "btn"; play.type = "button"; play.textContent = "Listen live";
      play.addEventListener("click", () => playAudio(onAir.streamUrl, onAir.title + " (live)"));
      row.appendChild(play); card.appendChild(row);
    } else {
      meta.textContent = upcoming.length
        ? "Next show: " + upcoming[0].title + " — " + fmtWhen(upcoming[0].scheduledStart)
        : "Next show time will be announced here once the schedule is set.";
      card.appendChild(meta);
    }
    stateHost.appendChild(card);
  }
  if (schedHost) {
    schedHost.innerHTML = "";
    const listed = shows.filter(s => s.status === "scheduled" || isOnAirShow(s))
      .sort((a, b) => new Date(a.scheduledStart || 0) - new Date(b.scheduledStart || 0));
    if (!listed.length) {
      const empty = document.createElement("div"); empty.className = "empty";
      empty.textContent = "Schedule coming soon. Live show times will appear here once Kamran's schedule is set — no date is shown until it is real.";
      schedHost.appendChild(empty);
    } else {
      const grid = document.createElement("div"); grid.className = "grid";
      listed.forEach(s => {
        const card = document.createElement("article"); card.className = "card station";
        const h = document.createElement("h3"); h.textContent = s.title; card.appendChild(h);
        const meta = document.createElement("p"); meta.className = "meta";
        meta.textContent = [fmtWhen(s.scheduledStart), s.scheduledEnd ? "to " + fmtWhen(s.scheduledEnd) : "", "Urdu"].filter(Boolean).join(" · ");
        card.appendChild(meta);
        const tag = document.createElement("span");
        tag.className = isOnAirShow(s) ? "tag tag-live" : "tag";
        tag.textContent = isOnAirShow(s) ? "● ON AIR" : "Scheduled";
        card.appendChild(tag);
        grid.appendChild(card);
      });
      schedHost.appendChild(grid);
    }
  }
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
  try {
    const res = await fetch("library.json", { cache: "no-store" });
    if (!res.ok) throw new Error("library load failed");
    books = (await res.json()).books || [];
  } catch {
    host.innerHTML = '<div class="empty">The library catalogue could not be loaded. Nothing is faked in its place.</div>';
    return;
  }
  renderBooks();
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
