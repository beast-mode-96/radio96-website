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
    empty.textContent = q
      ? `No results for "${q}". Try another search.`
      : document.body.dataset.page === "favourites"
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
  // Mirror core gate, stricter on the file: HTTPS audio only, never http
  // or a bare local path, and consent scope must name Radio96/broadcast.
  return e.status === "published" && typeof e.audioFile === "string"
    && e.audioFile.startsWith("https://")
    && e.consent && e.consent.date && e.consent.scope
    && /radio96|broadcast/i.test(e.consent.scope) && e.voiceType === "real";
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
async function fetchJsonTimeout(url, ms = 8000, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal, ...opts });
    const data = await res.json().catch(() => null);
    return { res, data };
  } finally { clearTimeout(timer); }
}
async function fetchBackendState() {
  const { res, data } = await fetchJsonTimeout(BACKEND_URL + "/state");
  if (!res.ok) throw new Error("backend state failed");
  if (!data || data.ok !== true) throw new Error("backend state invalid");
  return data;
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
    setChatClosed("The live room is full right now (" + limit + " listeners). Please try again shortly — listening on the Radio96 player above still works.");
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

/* Own live player (Sultan 2026-12-24: "Apna hi broadcastor bna do").
   Kamran's voice arrives as short standalone audio segments over a
   WebSocket relay; nothing is stored on the server. This player queues
   segments and plays them in order (about 2-4 seconds behind live).
   Late joiners start at the next segment. If the queue grows (slow
   device), old segments are dropped so playback stays near live. */
let listenWs = null;
let listenWanted = false;
let listenQueue = [];
let listenPlaying = false;
let listenMime = "";
let listenOnAir = false;
function listenStatus(text) {
  const el = document.getElementById("listen-status");
  if (el) el.textContent = text;
}
function listenTag(text, live) {
  const el = document.getElementById("listen-tag");
  if (el) { el.textContent = text; el.className = live ? "tag tag-live" : "tag tag-off"; }
}
function listenButton() {
  const btn = document.getElementById("listen-btn");
  if (!btn) return;
  btn.disabled = false;
  btn.textContent = listenWanted ? "Stop listening" : (listenOnAir ? "Listen live" : "Listen (off air)");
}
function playNextSegment() {
  const audio = document.getElementById("listen-audio");
  if (!audio || listenPlaying) return;
  while (listenQueue.length > 3) { const old = listenQueue.shift(); URL.revokeObjectURL(old); }
  const url = listenQueue.shift();
  if (!url) return;
  listenPlaying = true;
  audio.src = url;
  audio.play().then(() => {
    listenStatus("Listening live — Kamran's voice, about a few seconds behind real time.");
  }).catch(() => {
    listenPlaying = false;
    listenStatus("Tap Listen live again — your browser blocked sound from starting by itself.");
    listenWanted = false; listenButton();
  });
  audio.onended = () => { URL.revokeObjectURL(url); listenPlaying = false; playNextSegment(); };
  audio.onerror = () => { URL.revokeObjectURL(url); listenPlaying = false; playNextSegment(); };
}
function stopListening(message) {
  listenWanted = false;
  if (listenWs) { const ws = listenWs; listenWs = null; try { ws.close(); } catch { /* closed */ } }
  listenQueue.forEach(u => URL.revokeObjectURL(u));
  listenQueue = [];
  const audio = document.getElementById("listen-audio");
  if (audio) { try { audio.pause(); audio.removeAttribute("src"); } catch { /* ignore */ } }
  listenPlaying = false;
  if (message) listenStatus(message);
  listenButton();
}
function startListening() {
  if (!listenOnAir) {
    listenStatus("Kamran is off air right now. This player starts when he goes ON AIR — nothing is faked.");
    return;
  }
  listenWanted = true;
  listenButton();
  listenStatus("Connecting to the live voice…");
  let ws;
  try { ws = new WebSocket(BACKEND_URL.replace("https://", "wss://") + "/listen"); }
  catch { stopListening("Live voice is unavailable right now. Please try again shortly."); return; }
  listenWs = ws;
  ws.binaryType = "arraybuffer";
  ws.addEventListener("message", ev => {
    if (typeof ev.data === "string") {
      let m = null;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (!m) return;
      if (m.type === "live" && m.mime) {
        listenMime = m.mime;
        const audio = document.getElementById("listen-audio");
        if (audio && audio.canPlayType(m.mime.split(";")[0]) === "") {
          listenStatus("This browser cannot play the live voice format (" + m.mime.split(";")[0] + "). Please open this page in Chrome.");
        } else {
          listenStatus("Connected — Kamran's voice starts in a few seconds.");
        }
      } else if (m.type === "waiting") {
        listenStatus("Kamran is ON AIR, waiting for his microphone voice to connect…");
      } else if (m.type === "ended") {
        stopListening("Kamran's voice stream ended. If he is still ON AIR it will reconnect — tap Listen live again.");
      }
      return;
    }
    if (!listenWanted) return;
    const blob = new Blob([ev.data], { type: listenMime || "audio/webm" });
    listenQueue.push(URL.createObjectURL(blob));
    playNextSegment();
  });
  ws.addEventListener("close", () => {
    if (listenWs === ws) listenWs = null;
    if (listenWanted) stopListening("Live voice connection closed. If Kamran is still live, tap Listen live again.");
  });
}
function syncListenPlayer(state, onAir) {
  listenOnAir = !!onAir;
  const voiceLive = !!(state && state.broadcast && state.broadcast.live);
  listenTag(onAir ? (voiceLive ? "● LIVE VOICE" : "● ON AIR") : "OFF AIR", onAir);
  if (!onAir && listenWanted) {
    stopListening("Kamran is off air. The live voice and chat open again when he goes ON AIR.");
  } else if (!listenWanted) {
    listenStatus(onAir
      ? (voiceLive ? "Kamran's microphone is live. Tap Listen live to hear him." : "Kamran is ON AIR. His microphone voice is connecting…")
      : "Kamran is off air right now. Tap Listen live when he goes ON AIR.");
  }
  listenButton();
}
function wireListenPlayer() {
  const btn = document.getElementById("listen-btn");
  if (!btn || btn.dataset.wired) return;
  btn.dataset.wired = "1";
  btn.addEventListener("click", () => { listenWanted ? stopListening("Stopped. Tap Listen live to hear Kamran again.") : startListening(); });
  listenButton();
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
  wireListenPlayer();
  syncListenPlayer(reachable ? state : null, onAir);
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
        note.textContent = "Tap Listen live on the Radio96 player below.";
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
  if (!(b.status === "published" && b.licence && b.licence.basis && b.licence.proof
    && (hasPdf || hasAudio))) return false;
  // Mirror core/validate_library.py: a kamran-own book also needs Kamran's
  // recorded consent — real non-future date + scope naming Radio96/library.
  if (b.licence.basis === "kamran-own") {
    const d = b.licence.consentDate;
    const scope = b.licence.consentScope;
    if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const parsed = new Date(d + "T00:00:00Z");
    if (Number.isNaN(parsed.getTime()) || parsed > new Date()) return false;
    if (typeof scope !== "string" || !/radio96|library/i.test(scope)) return false;
  }
  return true;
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
    empty.textContent = q
      ? `No results for "${q}". Try another search.`
      : libraryFilter !== "all" && books.filter(isPublishedBook).length
        ? "No books match this filter. Try another filter."
        : books.filter(isPublishedBook).length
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
        const { res, data } = await fetchJsonTimeout("library.json");
        if (!res.ok || !data) throw new Error("library load failed");
        applyBooks(data.books || [],
          "Backend unreachable — showing the cached catalogue. Nothing is faked in its place.");
      } catch {
        // Source note must always resolve — never hang on "Loading…".
        if (sourceEl) sourceEl.textContent =
          "Backend unreachable and the cached catalogue could not be loaded. Nothing is faked in its place.";
        if (lastKey === null) {
          host.innerHTML = '<div class="empty">The library catalogue could not be loaded. Nothing is faked in its place.</div>';
        }
      }
    }
  });
}

/* Backend admin (admin.html, operator only, not linked in public nav).
   Host token lives in page memory only: never localStorage/sessionStorage,
   never sent anywhere except the backend Authorization header. Host and
   voice are fixed in code — Muhammad Kamran, real voice; a clone payload
   cannot be built from this page. Fail-closed: backend unreachable means
   state unknown, chat stays closed, actions report the error plainly. */
let adminTokenMemory = "";
let adminSessionMemory = ""; // fingerprint session, page memory only
let adminAuthStatusMemory = null; // last /admin/auth/status, page memory only
let detachedAdminLoginButton = null; // removed from screen after login, kept only so Logout can restore it
function adminAuthValue() { return adminSessionMemory || adminTokenMemory; }
let adminLastState = null;
const ADMIN_WRITE_BUTTONS = ["admin-listeners-refresh", "admin-onair", "admin-offair", "admin-sched-set",
  "admin-sched-clear", "admin-limit-set",
  "admin-mod-mute", "admin-mod-unmute", "admin-mod-remove"];
/* Buttons always stay clickable (Sultan 2026-12-24: disabled buttons look
   dead). Without a token a click explains and focuses the token field;
   nothing is sent. Security is unchanged: backend still rejects
   no-token/wrong-token with 401. */
function syncAdminWriteButtons() {
  ADMIN_WRITE_BUTTONS.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = false;
  });
}
function requireAdminToken() {
  if (adminAuthValue().trim().length > 0) return true;
  adminResult("Login with fingerprint first. Tap the big Login button at the top. Nothing was sent.");
  const btn = document.getElementById("admin-login");
  if (btn) { btn.scrollIntoView({ behavior: "smooth", block: "center" }); btn.focus(); }
  return false;
}
function adminWallToIso(value, timezone) {
  if (!value) return "";
  // Pakistan has no daylight saving: Asia/Karachi is always UTC+05:00.
  if (timezone === "Asia/Karachi") return value.length === 16 ? value + ":00+05:00" : value + "+05:00";
  const d = new Date(value);
  return isNaN(d) ? "" : d.toISOString();
}
function buildAdminOnAirPayload(v) {
  const payload = {
    host: "Muhammad Kamran",
    voiceType: "real",
    stationPage: (v.stationPage || "").trim(),
    schedule: {
      title: (v.title || "").trim(),
      startsAt: adminWallToIso(v.startsAt, v.timezone),
      endsAt: adminWallToIso(v.endsAt, v.timezone),
      timezone: (v.timezone || "Asia/Karachi").trim(),
    },
    consent: { date: v.consentDate || "", scope: (v.consentScope || "").trim() },
  };
  if ((v.streamUrl || "").trim()) payload.streamUrl = v.streamUrl.trim();
  return payload;
}
function validateAdminLimit(n) {
  return Number.isInteger(n) && n >= 1 && n <= 399 ? "" : "Listener limit must be a whole number from 1 to 399.";
}
function adminResult(text) {
  const el = document.getElementById("admin-result");
  if (el) el.textContent = text;
}
async function adminPost(path, body) {
  if (!adminAuthValue()) throw new Error("Login with fingerprint first. Nothing was sent.");
  const { res, data } = await fetchJsonTimeout(BACKEND_URL + path, 8000, {
    method: "POST",
    headers: { "authorization": "Bearer " + adminAuthValue(), "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok || !data || data.ok !== true) {
    const detail = res.status === 401
      ? "login rejected by the backend (401). Tap Login with fingerprint and try again"
      : data && Array.isArray(data.errors) ? data.errors.join("; ")
      : data && data.error ? data.error : "backend returned " + res.status;
    throw new Error(detail);
  }
  return data;
}
function renderAdminState(state) {
  adminLastState = state;
  const host = document.getElementById("admin-state");
  const chatNote = document.getElementById("admin-chat-note");
  const lib = document.getElementById("admin-library-status");
  if (!state) {
    if (host) host.innerHTML = '<div class="empty">Backend unreachable — state unknown. Radio is treated as OFF AIR and chat closed until the backend answers. Nothing is faked.</div>';
    if (chatNote) chatNote.textContent = "Backend unreachable — chat state unknown, treated as closed.";
    if (lib) lib.textContent = "Library status unknown — backend unreachable.";
    return;
  }
  const mainStatus = document.getElementById("admin-main-status");
  const mainListeners = document.getElementById("admin-main-listeners");
  const toggleBtn = document.getElementById("admin-toggle");
  if (mainStatus) mainStatus.textContent = state.onAir ? "● ON AIR — Kamran is live" : "OFF AIR — radio is off";
  if (mainListeners) mainListeners.textContent = "Listeners: " + (state.listenersPresent ?? 0) + " now · Today " + (state.dailyListeners ?? 0) + " / " + (state.dailyCapacity ?? 400)
    + (state.onAir ? (state.broadcast && state.broadcast.live
      ? " · Microphone voice LIVE · " + (state.broadcast.listeners ?? 0) + " listening"
      : " · Microphone voice not connected yet") : "");
  if (toggleBtn) toggleBtn.textContent = state.onAir ? "OFF AIR" : "ON AIR";
  const books = state.library && Array.isArray(state.library.books) ? state.library.books.length : 0;
  const sched = state.schedule
    ? (state.schedule.title || "Kamran Live") + " · " + fmtWhen(state.schedule.startsAt) + " – " + fmtWhen(state.schedule.endsAt) + " (" + (state.schedule.timezone || "") + ")"
    : "No schedule announced";
  if (host) {
    host.innerHTML = "";
    const grid = document.createElement("div"); grid.className = "state-grid";
    const cells = [
      ["Radio", state.onAir ? "● ON AIR" : "OFF AIR"],
      ["Chat", state.chatOpen ? "Open" : "Closed"],
      ["Microphone voice", state.broadcast && state.broadcast.live ? "LIVE · " + (state.broadcast.listeners ?? 0) + " listening" : "Not connected"],
      ["Listeners in chat", String(state.listenersInChat ?? 0) + " / " + state.maxListeners],
      ["Signed-in listeners", String(state.listenersPresent ?? 0) + " / " + state.maxListeners],
      ["Today (Pakistan day)", String(state.dailyListeners ?? 0) + " / " + (state.dailyCapacity ?? 400)],
      ["Listener limit", String(state.maxListeners)],
      ["Schedule", sched],
      ["Library books", String(books)],
    ];
    cells.forEach(([label, value]) => {
      const c = document.createElement("div"); c.className = "card";
      const sp = document.createElement("span"); sp.textContent = label;
      const b = document.createElement("b"); b.textContent = value;
      c.appendChild(sp); c.appendChild(b); grid.appendChild(c);
    });
    host.appendChild(grid);
  }
  const limit = document.getElementById("admin-limit");
  if (limit && document.activeElement !== limit) limit.value = state.maxListeners;
  if (chatNote) chatNote.textContent = state.onAir
    ? "Chat is open now. It closes automatically with OFF AIR."
    : "Chat is closed because radio is OFF AIR. It opens automatically with ON AIR.";
  if (lib) lib.textContent = books + " book(s) in the backend catalogue. Drive catalogue link: "
    + (books ? "books are being served by the backend." : "pending — Kamran's shared Drive folder is not linked yet, so the library honestly shows 0 books.");
}
async function refreshAdminState() {
  try {
    const state = await fetchBackendState();
    renderAdminState(state);
    return state;
  } catch {
    renderAdminState(null);
    return null;
  }
}
function adminVal(id) { const el = document.getElementById(id); return el ? el.value : ""; }
async function adminAction(label, fn) {
  try {
    const data = await fn();
    if (data && typeof data.onAir === "boolean") renderAdminState(data);
    else await refreshAdminState();
    adminResult(label + " — done. Backend confirmed.");
  } catch (e) {
    adminResult(label + " — failed: " + (e && e.message ? e.message : "backend unreachable") + ". Nothing was faked.");
    await refreshAdminState();
  }
}

async function refreshAdminListeners() {
  const host = document.getElementById("admin-listeners");
  if (!host) return;
  if (!requireAdminToken()) { host.textContent = "Login with fingerprint first, then refresh to see who is listening now. Nothing was sent."; return; }
  try {
    const { res, data } = await fetchJsonTimeout(BACKEND_URL + "/admin/listeners", 8000, {
      headers: { "authorization": "Bearer " + adminAuthValue() },
    });
    if (!res.ok || !data || data.ok !== true) throw new Error(res.status === 401 ? "login rejected by the backend (401). Tap Login with fingerprint and try again" : data && data.error ? data.error : "backend returned " + res.status);
    host.innerHTML = "";
    if (!data.listeners.length) {
      host.textContent = "No signed-in listeners right now (0 / " + data.maxListeners + "). Today: " + (data.dailyListeners ?? 0) + " / " + (data.dailyCapacity ?? 400) + " unique listeners (" + (data.dailyDate || "") + ", Asia/Karachi). Names appear here live only and are not stored.";
      return;
    }
    const list = document.createElement("ul"); list.className = "listener-list";
    data.listeners.forEach(l => {
      const li = document.createElement("li");
      li.textContent = l.name + " — joined " + fmtWhen(l.joinedAt);
      list.appendChild(li);
    });
    const head = document.createElement("p"); head.className = "meta";
    head.textContent = data.listenersPresent + " signed-in listener(s) now / limit " + data.maxListeners + ". Today: " + (data.dailyListeners ?? 0) + " / " + (data.dailyCapacity ?? 400) + " unique listeners (" + (data.dailyDate || "") + ", Asia/Karachi). Live only, not stored.";
    host.append(head, list);
  } catch (e) {
    host.textContent = "Listeners list failed: " + (e && e.message ? e.message : "backend unreachable") + ". Nothing was faked.";
  }
}

/* Easy fingerprint login (WebAuthn passkey). Private key never leaves the
   phone; backend stores only the public key. Session lives in page memory. */
function b64urlToBytes(str) {
  const pad = str.length % 4 ? "=".repeat(4 - (str.length % 4)) : "";
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
function bytesToB64url(buf) {
  let bin = "";
  new Uint8Array(buf).forEach(c => { bin += String.fromCharCode(c); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function adminAuthPost(path, body) {
  const headers = { "content-type": "application/json" };
  if (adminAuthValue()) headers.authorization = "Bearer " + adminAuthValue();
  const { res, data } = await fetchJsonTimeout(BACKEND_URL + path, 15000, {
    method: "POST", headers, body: JSON.stringify(body || {}),
  });
  if (!res.ok || !data || data.ok !== true) {
    throw new Error(data && data.error ? data.error : "backend returned " + res.status);
  }
  return data;
}
function passkeySupported() {
  return typeof window !== "undefined" && !!window.PublicKeyCredential && !!navigator.credentials;
}
/* One-button screen (Sultan 2026-12-24 16:55): after Kamran's one-time
   registration the Register button is GONE (removed, not disabled); after
   login the Login button is also GONE. Only status, listeners count and
   the one ON AIR / OFF AIR toggle remain, Settings collapsed below. */
function registerButtonAction(status) {
  if (!status) return "check";
  if (status.registered) return "gone";
  return status.registrationOpen ? "register" : "closed";
}
function removeRegisterButton() {
  const btn = document.getElementById("admin-register");
  if (btn) btn.remove();
}
function removeLoginButton() {
  const btn = document.getElementById("admin-login");
  if (btn) { detachedAdminLoginButton = btn; btn.remove(); }
}
function restoreLoginButton() {
  const row = document.getElementById("admin-auth-row");
  if (row && detachedAdminLoginButton && !document.getElementById("admin-login")) {
    row.appendChild(detachedAdminLoginButton);
  }
}
function applyAdminAuthStatus(data) {
  adminAuthStatusMemory = data || null;
  if (registerButtonAction(data) === "gone") removeRegisterButton();
  if (adminSessionMemory) { removeRegisterButton(); removeLoginButton(); }
  return registerButtonAction(data);
}
async function fetchAdminAuthStatus() {
  const { res, data } = await fetchJsonTimeout(BACKEND_URL + "/admin/auth/status", 8000);
  if (!res.ok || !data || data.ok !== true) throw new Error("status failed");
  applyAdminAuthStatus(data);
  return data;
}
async function refreshAdminAuthStatus() {
  const el = document.getElementById("admin-auth-status");
  if (!el) return;
  if (!passkeySupported()) {
    el.textContent = "This browser does not support fingerprint login. Open this page in Chrome on your phone.";
    return;
  }
  try {
    const data = await fetchAdminAuthStatus();
    el.textContent = adminSessionMemory
      ? "Logged in with fingerprint."
      : data.registered
        ? "Kamran fingerprint is registered. Kamran: tap Login with fingerprint."
        : data.registrationOpen
          ? "Kamran: tap Register host fingerprint now, on your own phone, and touch your fingerprint."
          : "Registration opens when Noor enables it. Kamran: wait for Noor to open it, then tap Register host fingerprint.";
  } catch {
    el.textContent = "Backend unreachable — fingerprint login cannot be checked right now.";
  }
}
function logoutFingerprint() {
  stopMic();
  adminSessionMemory = "";
  restoreLoginButton();
  adminResult("Logged out. Tap Login with fingerprint to log in again.");
  refreshAdminAuthStatus();
}
async function registerFingerprint() {
  if (!passkeySupported()) return adminResult("Fingerprint login is not supported in this browser. Open in Chrome on your phone.");
  try {
    const status = await fetchAdminAuthStatus();
    const action = registerButtonAction(status);
    if (action === "gone") return adminResult("Kamran fingerprint is already registered. Tap Login with fingerprint.");
    if (action === "closed") return adminResult("Registration opens when Noor enables it. Nothing was sent — wait for Noor to open it, then tap Register host fingerprint.");
    adminResult("Registering… touch your fingerprint when the phone asks.");
    const o = await adminAuthPost("/admin/auth/register/options", {});
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: b64urlToBytes(o.challenge),
      rp: o.rp,
      user: { id: new TextEncoder().encode(o.user.id), name: o.user.name, displayName: o.user.displayName },
      pubKeyCredParams: o.pubKeyCredParams,
      authenticatorSelection: o.authenticatorSelection,
      attestation: o.attestation,
      timeout: o.timeout,
      excludeCredentials: (o.excludeCredentials || []).map(c => ({ type: c.type, id: b64urlToBytes(c.id) })),
    }});
    const data = await adminAuthPost("/admin/auth/register/verify", {
      id: bytesToB64url(cred.rawId),
      response: {
        clientDataJSON: bytesToB64url(cred.response.clientDataJSON),
        attestationObject: bytesToB64url(cred.response.attestationObject),
      },
    });
    adminSessionMemory = data.session || "";
    removeRegisterButton(); removeLoginButton();
    adminResult("Done. Kamran fingerprint registered and logged in.");
  } catch (e) {
    adminResult("Register failed: " + (e && e.message ? e.message : "cancelled") + ". Tap Register fingerprint and try again.");
  }
  refreshAdminAuthStatus();
}
async function loginFingerprint() {
  if (!passkeySupported()) return adminResult("Fingerprint login is not supported in this browser. Open in Chrome on your phone.");
  try {
    adminResult("Logging in… touch your fingerprint when the phone asks.");
    const o = await adminAuthPost("/admin/auth/login/options", {});
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: b64urlToBytes(o.challenge),
      rpId: o.rpId,
      allowCredentials: (o.allowCredentials || []).map(c => ({ type: c.type, id: b64urlToBytes(c.id) })),
      userVerification: o.userVerification,
      timeout: o.timeout,
    }});
    const data = await adminAuthPost("/admin/auth/login/verify", {
      id: bytesToB64url(cred.rawId),
      response: {
        clientDataJSON: bytesToB64url(cred.response.clientDataJSON),
        authenticatorData: bytesToB64url(cred.response.authenticatorData),
        signature: bytesToB64url(cred.response.signature),
      },
    });
    adminSessionMemory = data.session || "";
    removeRegisterButton(); removeLoginButton();
    adminResult("Done. You are logged in with fingerprint.");
  } catch (e) {
    adminResult("Login failed: " + (e && e.message ? e.message : "cancelled") + (adminAuthStatusMemory && adminAuthStatusMemory.registered ? ". Tap Login with fingerprint and try again." : ". If this is the first time, tap Register host fingerprint."));
  }
  refreshAdminAuthStatus();
}

/* One-button host control (Sultan 2026-12-24): Kamran sees one big
   ON AIR / OFF AIR toggle. Defaults are automatic: Kamran real voice,
   station page, Asia/Karachi, chat opens with the show, limit 399.
   Pressing ON AIR is Kamran's consent for this show. */
function oneButtonOnAirPayload(now = new Date()) {
  const start = new Date(now.getTime() - 60 * 1000);
  const end = new Date(now.getTime() + 12 * 60 * 60 * 1000);
  const pkDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(now);
  return {
    host: "Muhammad Kamran",
    voiceType: "real",
    stationPage: "https://beast-mode-96.github.io/radio96-website/live.html",
    schedule: { title: "Kamran Live — Urdu Podcast", startsAt: start.toISOString(),
      endsAt: end.toISOString(), timezone: "Asia/Karachi" },
    consent: { date: pkDate, scope: "Live broadcast on Radio96 — host pressed ON AIR" },
  };
}

/* Own broadcaster (Sultan 2026-12-24): Kamran presses ON AIR, taps Allow
   for the microphone, and his voice streams from this page. No BUTT, no
   Caster encoder, no settings, no key to type. Audio is recorded as
   short standalone segments and relayed live; the server stores none
   of it. OFF AIR stops the microphone and closes chat together. */
const MIC_SEGMENT_MS = 2000;
let micStream = null;
let micSocket = null;
let micRecorder = null;
let micTimer = null;
let micMime = "";
let micStopping = false;
let micReconnects = 0;
function pickMicMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  for (const c of candidates) if (MediaRecorder.isTypeSupported(c)) return c;
  return "";
}
function micStatus(text) {
  const el = document.getElementById("admin-mic-status");
  if (el) el.textContent = text;
}
async function connectMicSocket() {
  const ticketData = await adminPost("/admin/broadcast/ticket", {});
  const ws = new WebSocket(BACKEND_URL.replace("https://", "wss://")
    + "/broadcast?ticket=" + encodeURIComponent(ticketData.ticket));
  micSocket = ws;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("voice connection timed out")), 10000);
    ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error("voice connection failed")); }, { once: true });
  });
  ws.send(JSON.stringify({ type: "hello", mime: micMime }));
  ws.addEventListener("message", ev => {
    try {
      const m = JSON.parse(ev.data);
      if (m && m.type === "live") micStatus("Microphone LIVE — your voice is on Radio96 now. Listeners: " + (m.listeners ?? 0) + ". Press OFF AIR to stop.");
      if (m && m.type === "error") micStatus("Voice problem: " + m.error + ". Press OFF AIR, then ON AIR again.");
    } catch { /* ignore */ }
  });
  ws.addEventListener("close", () => {
    if (micSocket === ws) micSocket = null;
    if (!micStopping && micStream && adminLastState && adminLastState.onAir && micReconnects < 5) {
      micReconnects++;
      micStatus("Voice connection dropped — reconnecting (" + micReconnects + "/5)… keep this page open.");
      setTimeout(() => {
        if (!micStopping && micStream) {
          connectMicSocket().then(() => { micReconnects = 0; })
            .catch(() => micStatus("Voice could not reconnect. Press OFF AIR, then ON AIR again."));
        }
      }, 2000);
    }
  });
}
function recordMicSegment() {
  if (micStopping || !micStream) return;
  const chunks = [];
  let recorder;
  try {
    recorder = new MediaRecorder(micStream, { mimeType: micMime, audioBitsPerSecond: 64000 });
  } catch {
    micStatus("This browser cannot record microphone audio for Radio96. Open this page in Chrome.");
    return;
  }
  micRecorder = recorder;
  recorder.addEventListener("dataavailable", ev => { if (ev.data && ev.data.size) chunks.push(ev.data); });
  recorder.addEventListener("stop", async () => {
    if (!micStopping && micStream) recordMicSegment(); // next segment first: smallest gap
    const blob = new Blob(chunks, { type: micMime });
    if (blob.size && micSocket && micSocket.readyState === WebSocket.OPEN) {
      const buf = await blob.arrayBuffer();
      if (micSocket && micSocket.readyState === WebSocket.OPEN) {
        micSocket.send(JSON.stringify({ type: "segment", bytes: buf.byteLength }));
        micSocket.send(buf);
      }
    }
  });
  recorder.start();
  micTimer = setTimeout(() => { try { recorder.stop(); } catch { /* already stopped */ } }, MIC_SEGMENT_MS);
}
async function startMic() {
  micMime = pickMicMime();
  if (!micMime || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("this browser cannot broadcast microphone audio. Open this page in Chrome on the desktop");
  }
  micStatus("Tap Allow when the browser asks for the microphone…");
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  micStopping = false;
  micReconnects = 0;
}
function stopMic() {
  micStopping = true;
  if (micTimer) { clearTimeout(micTimer); micTimer = null; }
  if (micRecorder && micRecorder.state !== "inactive") { try { micRecorder.stop(); } catch { /* ignore */ } }
  micRecorder = null;
  if (micSocket) { const ws = micSocket; micSocket = null; try { ws.close(); } catch { /* closed */ } }
  if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; }
  micStatus("Microphone off. Press ON AIR and tap Allow to broadcast your voice.");
}
/* Full show start: microphone first (so a denied mic never shows a fake
   ON AIR), then backend ON AIR (chat opens), then voice socket. If the
   voice socket fails, roll back to OFF AIR honestly. */
async function startShow(payload) {
  await startMic();
  try {
    const data = await adminPost("/admin/on-air", payload);
    renderAdminState(data);
    await connectMicSocket();
    recordMicSegment();
    micStatus("Microphone connecting — your voice goes live in a few seconds. Keep this page open.");
    return data;
  } catch (e) {
    try { await adminPost("/admin/off-air", {}); } catch { /* already off */ }
    stopMic();
    throw e;
  }
}
async function stopShow() {
  stopMic();
  const data = await adminPost("/admin/off-air", {});
  renderAdminState(data);
  return data;
}

async function toggleOnAir() {
  if (!requireAdminToken()) return;
  if (adminLastState && adminLastState.onAir) {
    if (!window.confirm("Go OFF AIR now? Microphone and chat close with the radio.")) return;
    return adminAction("OFF AIR", stopShow);
  }
  return adminAction("ON AIR", () => startShow(oneButtonOnAirPayload()));
}
function initAdmin() {
  if (!document.getElementById("admin-root")) return;
  const tokenInput = document.getElementById("admin-token");
  if (tokenInput) tokenInput.addEventListener("input", () => {
    adminTokenMemory = tokenInput.value;
    syncAdminWriteButtons();
  });
  const clear = document.getElementById("admin-token-clear");
  if (clear) clear.addEventListener("click", () => {
    adminTokenMemory = ""; if (tokenInput) tokenInput.value = "";
    syncAdminWriteButtons();
    adminResult("Host token cleared from this page's memory.");
  });
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  on("admin-toggle", toggleOnAir);
  on("admin-register", registerFingerprint);
  on("admin-login", loginFingerprint);
  on("admin-logout", logoutFingerprint);
  refreshAdminAuthStatus();
  on("admin-listeners-refresh", refreshAdminListeners);
  on("admin-refresh", async () => {
    const state = await refreshAdminState();
    adminResult(state ? "State refreshed from the backend." : "Backend unreachable — state unknown, treated as OFF AIR, chat closed.");
  });
  on("admin-onair", () => {
    if (!requireAdminToken()) return;
    const consentOk = document.getElementById("admin-consent")?.checked;
    const payload = buildAdminOnAirPayload({
      title: adminVal("admin-title"), startsAt: adminVal("admin-start"), endsAt: adminVal("admin-end"),
      timezone: adminVal("admin-timezone") || "Asia/Karachi", stationPage: adminVal("admin-station"),
      streamUrl: adminVal("admin-stream"), consentDate: adminVal("admin-consent-date"),
      consentScope: adminVal("admin-consent-scope"),
    });
    if (!payload.schedule.title) return adminResult("Go ON AIR — failed: enter a show title first.");
    if (!payload.schedule.startsAt || !payload.schedule.endsAt || !(new Date(payload.schedule.startsAt) < new Date(payload.schedule.endsAt)))
      return adminResult("Go ON AIR — failed: start must be before end.");
    if (!payload.stationPage.startsWith("https://") && !(payload.streamUrl || "").startsWith("https://"))
      return adminResult("Go ON AIR — failed: an HTTPS station page or stream URL is required.");
    if (!consentOk || !payload.consent.date || !/radio96/i.test(payload.consent.scope))
      return adminResult("Go ON AIR — failed: Kamran's per-show consent (tick, date, scope naming Radio96) is required.");
    if (!window.confirm("Go ON AIR now? Kamran live, real voice, chat opens with the show.")) return;
    adminAction("Go ON AIR", () => startShow(payload));
  });
  on("admin-offair", () => {
    if (!requireAdminToken()) return;
    if (!window.confirm("Go OFF AIR now? Microphone and chat close with the radio.")) return;
    adminAction("Go OFF AIR", stopShow);
  });
  on("admin-sched-set", () => {
    if (!requireAdminToken()) return;
    const timezone = adminVal("admin-sched-timezone") || "Asia/Karachi";
    const schedule = {
      title: adminVal("admin-sched-title").trim(),
      startsAt: adminWallToIso(adminVal("admin-sched-start"), timezone),
      endsAt: adminWallToIso(adminVal("admin-sched-end"), timezone),
      timezone,
    };
    if (!schedule.startsAt || !schedule.endsAt || !(new Date(schedule.startsAt) < new Date(schedule.endsAt)))
      return adminResult("Announce schedule — failed: start must be before end.");
    adminAction("Announce schedule", () => adminPost("/admin/schedule", { schedule }));
  });
  on("admin-sched-clear", () => { if (!requireAdminToken()) return; adminAction("Clear schedule", () => adminPost("/admin/schedule", { schedule: null })); });
  on("admin-limit-set", () => {
    if (!requireAdminToken()) return;
    const n = Number(adminVal("admin-limit"));
    const err = validateAdminLimit(n);
    if (err) return adminResult("Set listener limit — failed: " + err);
    adminAction("Set listener limit", () => adminPost("/admin/max-listeners", { maxListeners: n }));
  });
  const moderate = (type, label) => () => {
    if (!requireAdminToken()) return;
    const name = adminVal("admin-mod-name").trim();
    if (!name) return adminResult(label + " — failed: enter the listener's display name first.");
    adminAction(label + " " + name, () => adminPost("/room/moderate", { type, name }));
  };
  on("admin-mod-mute", moderate("mute", "Mute"));
  on("admin-mod-unmute", moderate("unmute", "Unmute"));
  on("admin-mod-remove", moderate("ban", "Remove"));
  syncAdminWriteButtons();
  refreshAdminState().then(state => adminResult(state
    ? "Backend connected. Tap Login with fingerprint, then operate from here."
    : "Backend unreachable — state unknown, treated as OFF AIR, chat closed."));
}
if (typeof window !== "undefined") {
  window.Radio96Admin = { buildAdminOnAirPayload, validateAdminLimit, adminWallToIso, renderAdminState, oneButtonOnAirPayload, registerButtonAction, pickMicMime };
}


/* Listener sign up / login / logout — device profile, honestly labelled.
   Bootstrap-style UI in the one theme (no heavy Bootstrap/Ionic import),
   JS logic here. There is NO server account and NO password: the profile
   (display name + optional email) is stored only on this device, in line
   with the 96 one-login direction (real 96 wiring pending) and sealed
   customer data. Email never leaves the device. While signed in, the
   backend receives ephemeral presence only (random session id + display
   name, heartbeat, TTL expiry, memory only, no history/log) so the host
   can see who is listening now; public state shows the count only.
   Logout removes presence and clears the device profile. */
const PROFILE_KEY = "radio96.profile.v1";
const PRESENCE_HEARTBEAT_MS = 30000;
let presenceTimer = null;
function listenerProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
    return p && typeof p.name === "string" && p.name.trim() ? p : null;
  } catch { return null; }
}
function newSessionId() {
  const a = new Uint8Array(12);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a)
    : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); });
  return "s-" + [...a].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function presencePost(path, body) {
  const { res, data } = await fetchJsonTimeout(BACKEND_URL + path, 8000, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body), keepalive: path === "/presence/leave",
  });
  return { res, data };
}
async function presenceJoin(profile) {
  try {
    const { res, data } = await presencePost("/presence/join",
      { sessionId: profile.sessionId, name: profile.name });
    if (res.status === 403) return data && data.code === "daily-full" ? "daily-full" : "full";
    return res.ok && data && data.ok ? "ok" : "error";
  } catch { return "error"; }
}
function startPresence(profile) {
  stopPresence(false);
  presenceJoin(profile);
  presenceTimer = setInterval(() => {
    if (document.hidden) return;
    presencePost("/presence/heartbeat", { sessionId: profile.sessionId, name: profile.name })
      .catch(() => { /* next heartbeat retries; TTL keeps it honest */ });
  }, PRESENCE_HEARTBEAT_MS);
}
function stopPresence(sendLeave) {
  if (presenceTimer) { clearInterval(presenceTimer); presenceTimer = null; }
  const p = listenerProfile();
  if (sendLeave && p && p.sessionId) {
    presencePost("/presence/leave", { sessionId: p.sessionId }).catch(() => {});
  }
}
function renderAuthNav() {
  const host = document.getElementById("auth-nav");
  if (!host) return;
  const p = listenerProfile();
  host.innerHTML = "";
  if (p) {
    const who = document.createElement("span");
    who.className = "auth-who"; who.textContent = "Hi, " + p.name;
    const out = document.createElement("button");
    out.className = "btn btn-ghost auth-btn"; out.type = "button"; out.textContent = "Logout";
    out.addEventListener("click", logoutListener);
    host.append(who, out);
  } else {
    const up = document.createElement("button");
    up.className = "btn auth-btn"; up.type = "button"; up.textContent = "Sign up";
    up.addEventListener("click", () => openAuthDialog("signup"));
    const inBtn = document.createElement("button");
    inBtn.className = "btn btn-ghost auth-btn"; inBtn.type = "button"; inBtn.textContent = "Login";
    inBtn.addEventListener("click", () => openAuthDialog("login"));
    host.append(up, inBtn);
  }
  const chatName = document.getElementById("chat-name");
  if (chatName && p && !chatName.value) chatName.value = p.name;
}
function closeAuthDialog() { document.getElementById("auth-dialog")?.remove(); }
function openAuthDialog(mode) {
  closeAuthDialog();
  const saved = listenerProfile();
  const wrap = document.createElement("div");
  wrap.className = "auth-overlay"; wrap.id = "auth-dialog";
  wrap.innerHTML = "";
  const card = document.createElement("div"); card.className = "card auth-card";
  const h = document.createElement("h3");
  h.textContent = mode === "signup" ? "Sign up as a listener" : "Listener login";
  const note = document.createElement("p"); note.className = "meta";
  note.textContent = "Device profile only — no password, no server account. Your name and optional email stay on this device; email is never sent to us. While you are signed in, the host can see your display name in the current listeners list (live only, not stored). Real 96 one-login wiring is still pending; listening never needs a login.";
  const nameLabel = document.createElement("label");
  nameLabel.className = "admin-label"; nameLabel.textContent = "Display name";
  const name = document.createElement("input");
  name.className = "form-control"; name.type = "text"; name.maxLength = 30;
  name.placeholder = "Your name"; name.autocomplete = "nickname";
  if (saved) name.value = saved.name;
  const emailLabel = document.createElement("label");
  emailLabel.className = "admin-label"; emailLabel.textContent = "Email (optional, stays on this device)";
  const email = document.createElement("input");
  email.className = "form-control"; email.type = "email"; email.maxLength = 120;
  email.placeholder = "you@example.com"; email.autocomplete = "email";
  if (saved && saved.email) email.value = saved.email;
  const msg = document.createElement("p"); msg.className = "meta"; msg.setAttribute("aria-live", "polite");
  const row = document.createElement("div"); row.className = "row";
  const submit = document.createElement("button");
  submit.className = "btn"; submit.type = "button";
  submit.textContent = mode === "signup" ? "Sign up" : "Login";
  submit.addEventListener("click", async () => {
    const cleanName = name.value.trim().slice(0, 30);
    const cleanEmail = email.value.trim().slice(0, 120);
    if (cleanName.length < 2) { msg.textContent = "Enter a display name (at least 2 characters)."; name.focus(); return; }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      msg.textContent = "That email does not look valid. Fix it or leave it empty — it stays on this device either way.";
      email.focus(); return;
    }
    const profile = { name: cleanName, email: cleanEmail,
      sessionId: (saved && saved.sessionId) || newSessionId(),
      signedUpAt: (saved && saved.signedUpAt) || new Date().toISOString() };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    submit.disabled = true; msg.textContent = "Signing in…";
    const joined = await presenceJoin(profile);
    if (joined === "full" || joined === "daily-full") {
      msg.textContent = joined === "daily-full"
        ? "Today's listener capacity is full (400 listeners per day). Your profile is saved on this device; please come back tomorrow."
        : "The listener room is full right now (limit 399). Your profile is saved on this device; please try again shortly.";
      submit.disabled = false; renderAuthNav(); return;
    }
    startPresence(profile);
    renderAuthNav();
    msg.textContent = joined === "ok"
      ? "Welcome, " + cleanName + ". You are signed in on this device."
      : "Signed in on this device. Live presence could not reach the backend right now; it will retry automatically.";
    setTimeout(closeAuthDialog, 900);
  });
  const cancel = document.createElement("button");
  cancel.className = "btn btn-ghost"; cancel.type = "button"; cancel.textContent = "Cancel";
  cancel.addEventListener("click", closeAuthDialog);
  row.append(submit, cancel);
  card.append(h, note, nameLabel, name, emailLabel, email, msg, row);
  wrap.appendChild(card);
  wrap.addEventListener("click", ev => { if (ev.target === wrap) closeAuthDialog(); });
  document.body.appendChild(wrap);
  name.focus();
}
function logoutListener() {
  stopPresence(true);
  localStorage.removeItem(PROFILE_KEY);
  closeAuthDialog();
  renderAuthNav();
}
function initAuth() {
  renderAuthNav();
  const p = listenerProfile();
  if (p) startPresence(p);
  window.addEventListener("pagehide", () => {
    const prof = listenerProfile();
    if (prof && prof.sessionId && navigator.sendBeacon) {
      navigator.sendBeacon(BACKEND_URL + "/presence/leave",
        new Blob([JSON.stringify({ sessionId: prof.sessionId })], { type: "text/plain" }));
    }
  });
}
if (typeof window !== "undefined") {
  window.Radio96Auth = { listenerProfile, logoutListener, openAuthDialog };
}

async function init() {
  wirePlayer();
  initAuth();
  const search = document.getElementById("search");
  if (search) search.addEventListener("input", renderList);
  renderEpisodes();
  renderLive();
  renderLibrary();
  initAdmin();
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
