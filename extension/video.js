// MyNoX Download Manager's download button over videos (a content script, in every page and
// frame). Our own design: a small pill at the video's edge that appears while the pointer is
// over the video (or it has the keyboard's focus) and fades when the pointer rests or leaves.
// Clicking it opens the app's Download video window for this page (an embedded player's own
// address, which yt-dlp understands), with the video's own address when it has a plain one. It can be dragged along the video's edge, and stays where
// it was put on that site. Its menu hides it on this video, keeps it off the site (the app's
// Options → General → Download panels lists those sites), or opens those settings. The app
// decides where it may show at all (the native host: integration on, this browser captured,
// the button on, the site not excluded).
(() => {
  // One button per page: a copy cut off from the extension (after an update) gives way to the
  // new one.
  const prev = globalThis.__mynoxVideoButton;
  if (prev && typeof prev === "object" && prev.alive()) return;
  if (prev && typeof prev.teardown === "function") prev.teardown();
  const ext = globalThis.browser ?? globalThis.chrome;

  // A video worth a button: big enough to be content, not a short muted looping clip (an
  // animated picture or a background). A sound player (<audio> with controls) gets one too.
  const MIN_W = 200;
  const MIN_H = 112;
  const MIN_AUDIO_H = 24;
  const CLIP_S = 15;
  // Shown this long after the pointer last moved over the video, kept while it is on the button.
  const IDLE_MS = 2600;
  const INSET = 10;
  const DRAG_PX = 4;
  // Our app icon (extension/icons/icon-48.png, as data: no extension file is exposed to pages).
  const LOGO = "data:image/png;base64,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";

  const t = (key, ...subs) => ext.i18n.getMessage(key, subs) || FALLBACK[key] || key;
  const FALLBACK = {
    video_download: "Download video",
    video_more: "More options",
    video_hide_here: "Hide on this video",
    video_settings: "Button settings...",
    video_sent: "Sent to MyNoX Download Manager",
    video_failed: "MyNoX Download Manager isn't installed or didn't start",
    video_off: "The download button is off on this site",
    video_drm: "Protected video: it can't be saved",
    video_unnamed: "Can't tell which video this is: open its own page and try there",
    video_drag: "Drag to move it along the video's edge",
    video_panel: "Download as",
    video_panel_video: "Video · MP4",
    video_panel_audio: "Audio",
    video_panel_best: "Best quality",
    video_panel_original: "Original",
    video_panel_original_note: "as the site has it",
    video_panel_window: "More options…",
  };
  // The panel's formats (mynox_ipc::VIDEO_FORMATS): the app downloads in it at once. Of the
  // numbered ones it shows those the video has (`showFormats`).
  const FORMATS = {
    video: [
      ["best", null, "MP4"],
      ["4320", "4320p", "8K"],
      ["2160", "2160p", "4K"],
      ["1440", "1440p", "2K"],
      ["1080", "1080p", "Full HD"],
      ["720", "720p", "HD"],
      ["480", "480p", "SD"],
      ["360", "360p", "SD"],
      ["240", "240p", "SD"],
      ["144", "144p", "SD"],
    ],
    audio: [
      ["mp3-320", "MP3", "320 kbps"],
      ["mp3-128", "MP3", "128 kbps"],
      ["opus", "Opus", "160 kbps"],
      ["audio", null, null],
    ],
  };
  // To the background. After the extension was updated or removed, this page's copy of the script
  // is cut off from it (calls throw at once): then it takes itself away.
  const send = (m) => {
    try {
      if (!ext.runtime?.id) throw new Error("gone");
      return ext.runtime.sendMessage(m).catch(() => ({ ok: false }));
    } catch {
      teardown();
      return Promise.resolve({ ok: false, gone: true });
    }
  };
  const host = location.hostname;
  // The address the app looks the video up by — the video's, not the page's. Most pages that play
  // a video are not the video's page: YouTube's home, a search, a channel or a playlist carries a
  // list in its address ("recommended", the results, the channel's videos), and yt-dlp reads such
  // an address as the list, so the app offered the whole feed instead of the video the button was
  // on. A watch page opened from a mix or a playlist has the same problem one level down
  // (…&list=…&index=…): its own page is watch?v=<id>, and nothing else.
  //
  // Null when the page plays a video but its DOM doesn't name it: YouTube's channel masthead player
  // has no video-id attribute, no link to the video inside the player and a blob: source. The page
  // itself never goes to the app then (a channel is a whole list to yt-dlp): the background asks
  // the player what it plays, in the page's own world (background.js playingVideo), and this
  // answer is only what it falls back on.
  function videoPage(v) {
    const watch = (id) =>
      /^[\w-]+$/.test(id || "") ? `https://www.youtube.com/watch?v=${id}` : null;
    try {
      const url = new URL(location.href);
      const name = url.hostname.replace(/^(www|m|music)\./, "");
      if (name === "youtu.be") {
        const id = url.pathname.split("/")[1];
        if (watch(id)) return `https://youtu.be/${id}`;
      }
      if (name === "youtube.com" || name === "youtube-nocookie.com") {
        // An embed's own page is the video's (…/embed/<id>).
        if (url.pathname.startsWith("/embed/")) {
          const id = watch(url.pathname.split("/")[2]);
          if (id) return id;
        }
        // A Short's or a live stream's own page (/shorts/<id>, /live/<id>). yt-dlp reads these as
        // the same one video as watch?v=<id>.
        const [, kind, pathId] = url.pathname.split("/");
        if (kind === "shorts" || kind === "live") {
          const id = watch(pathId);
          if (id) return id;
        }
        // The page is this video's own: a watch page, with or without a list on it.
        const own = watch(url.searchParams.get("v"));
        if (own && url.pathname.startsWith("/watch")) return own;
        const shown = watch(document.querySelector("ytd-watch-flexy")?.getAttribute("video-id"));
        if (shown && url.pathname.startsWith("/watch")) return shown;
        const player = watch(document.querySelector("#movie_player")?.getAttribute("video-id"));
        if (player) return player;
        // A player inside the card it belongs to (a feed, a search, a playlist): the card links to
        // the video. Only a container that names exactly one video counts — walking on into the
        // page's column would find some other card's link and send the wrong video, which is worse
        // than sending none.
        for (let node = v, i = 0; node && i < 12; i += 1, node = node.parentElement) {
          const ids = new Set();
          for (const a of node.querySelectorAll?.('a[href*="/watch?"], a[href*="youtu.be/"]') || []) {
            const link = new URL(a.href, location.href);
            const id = link.hostname.endsWith("youtu.be")
              ? link.pathname.split("/")[1]
              : link.searchParams.get("v");
            if (watch(id)) ids.add(id);
          }
          if (ids.size === 1) return watch([...ids][0]);
          if (ids.size > 1) break;
        }
        // A page that plays a video and names none: not the video's page, so not the app's.
        return null;
      }
    } catch {
      // Not an address this page can reason about: its own follows.
    }
    return location.href;
  }

  // The address this page first loaded at (`download`: a page that moves in place keeps its first
  // page's og:title).
  const landedAt = location.href;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // "Hide on this video": the video's address (players reuse one element for the next video),
  // else the element.
  const dismissed = new WeakSet();
  const dismissedSrc = new Set();
  const isDismissed = (v) => dismissed.has(v) || (v.currentSrc && dismissedSrc.has(v.currentSrc));
  // May it show here? The app's answer (Options: the button on, the site not listed), asked
  // again when older than ASK_MS, so a change in Options reaches a page already open (#532: one
  // that never reloads, as YouTube's, kept the button for good). `never`: this page's own
  // "Never on this site".
  let allowed = null;
  let askedAt = 0;
  let asking = null;
  let never = false;
  let placed = false;
  const ASK_MS = 5000;
  const answered = () => allowed !== null && Date.now() - askedAt < ASK_MS;
  let place = { x: 1, y: 0 }; // where on the edge: fractions of the room, top right by default
  let chosen = false; // the user put it where it is (dragged it, on this site): theirs, never moved for a page's control
  let auto = { v: null, at: null, t: 0 }; // the spot found for this video, kept for a moment
  const AUTO_MS = 400;
  // Where it is on the screen, while the pointer is on it (#560): { v, left, top }.
  let pinned = null;
  let video = null; // the video it is over
  // A video gone from under its button (#503): a hover-to-play preview (YouTube's thumbnails)
  // stops as soon as the pointer leaves it for the button, since the page sees the pointer go.
  // The button stays where it was, for that video, while the pointer is on it (or its menu is
  // open), or for HOLD_MS while the pointer is still over where the video was, on its way to it;
  // a click downloads what the video was playing.
  let held = null; // { r: the video's last rectangle, at: the button's spot, d: what download sends, since }
  const HOLD_MS = 1500;
  let lastRect = null; // the video's rectangle when the button was last placed over it
  let entered = null; // what download would send, taken as the pointer reached the button: { v, d, t }
  let lastMove = 0;
  let pointer = { x: -1, y: -1 };
  let menuOpen = false;
  // The format panel (a click on the button): open like the menu, and kept on screen as it is.
  let panelOpen = false;
  const opened = () => menuOpen || panelOpen;
  // The last key pressed anywhere in the page: the player's focus keeps the button only for a
  // moment after one (see playerFocused).
  let lastKey = 0;
  let dragging = null;
  let busy = false;
  let flashing = false;
  let raf = 0;
  let scan = 0;
  // Kept on screen while the keyboard is on it (not after a mouse click: that leaves focus too),
  // or on the video's player (its own controls).
  const keyboardOn = () =>
    Boolean(shadow.activeElement && shadow.activeElement.matches(":focus-visible")) || playerFocused();
  let focusedPlayer = null;
  // The player has the keyboard's focus (#480). In fullscreen only while a key was pressed
  // lately: it fades there like the player's own controls once the keys rest. Kept for as long
  // as the player held the focus, it never went in fullscreen: the key that went fullscreen (F)
  // leaves the player focused, and the pointer, resting on the screen-wide video, never moves.
  const playerFocused = () =>
    Boolean(video && focusedPlayer && document.activeElement === focusedPlayer &&
      focusedPlayer.contains(video) && focusedPlayer.matches(":focus-visible") &&
      (!document.fullscreenElement || Date.now() - lastKey < IDLE_MS));

  // ---- the button: a closed shadow tree the page's styles and scripts can't reach ----------
  const root = document.createElement("mynox-video-button");
  // Each with !important: a page's own rules can't hide or move it.
  for (const [k, v] of Object.entries({
    all: "initial", position: "fixed", "z-index": "2147483647", left: "0", top: "0", display: "none",
    contain: "layout style", opacity: "1", visibility: "visible", "pointer-events": "auto",
  })) root.style.setProperty(k, v, "important");
  const shadow = root.attachShadow({ mode: "closed" });
  const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
/* A light, glossy panel that stands out over a dark video, with our icon: the classic download
   button's feel, made modern (rounded, crisp type, soft shadow and motion). */
.pill {
  display: flex; align-items: stretch; height: 34px; border-radius: 9px;
  background: linear-gradient(#ffffff, #f1f4f8 48%, #e3e8ef 52%, #eef2f6);
  color: #17324d; border: 1px solid rgba(23, 50, 77, .28);
  box-shadow: 0 4px 14px rgba(0, 0, 0, .32), 0 1px 0 rgba(255, 255, 255, .9) inset;
  font: 600 13px/1 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  opacity: 0; transform: translateY(-3px) scale(.98);
  transition: opacity .16s ease-out, transform .16s ease-out, filter .12s;
  user-select: none; -webkit-user-select: none; touch-action: none; white-space: nowrap;
}
.pill.shown { opacity: 1; transform: none; }
.pill.dragging { cursor: grabbing; box-shadow: 0 10px 28px rgba(0, 0, 0, .45); transition: none; }
.pill.dragging .go { cursor: grabbing; }
.pill.ok { background: linear-gradient(#f2fff6, #d4f3df); border-color: #2f9a5b; color: #135c33; }
.pill.err { background: linear-gradient(#fff4f4, #f6d6d6); border-color: #c24848; color: #7d1f1f; }
/* Sent, waiting for the app: the logo breathes and the button takes no other click. */
.pill.busy { cursor: progress; }
.pill.busy button { pointer-events: none; }
.pill.busy .go img { animation: mynox-busy .9s ease-in-out infinite alternate; }
@keyframes mynox-busy { from { opacity: 1; transform: scale(1); } to { opacity: .45; transform: scale(.86); } }
button {
  /* all: unset resets box-sizing too, past the rule above: without it a menu item's 100 % width
     plus its padding ran past the menu's edge (#81). */
  all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px;
  color: inherit; cursor: pointer; font: inherit;
}
.go { padding: 0 12px 0 8px; border-radius: 8px 0 0 8px; cursor: grab; }
.more { padding: 0 9px; border-left: 1px solid rgba(23, 50, 77, .18); border-radius: 0 8px 8px 0; }
.go:hover, .more:hover { background: linear-gradient(rgba(214, 232, 255, .9), rgba(182, 212, 250, .9)); }
.go:active, .more:active { background: rgba(160, 196, 242, .9); }
button:focus-visible { outline: 2px solid #2a78d6; outline-offset: -2px; }
.go img { width: 22px; height: 22px; flex: none; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .25)); }
.more svg { width: 12px; height: 12px; color: #3b5876; }
.compact .label { display: none; }
.compact .go { padding: 0 6px; border-radius: 8px 0 0 8px; }
.menu {
  position: absolute; min-width: 210px; padding: 4px; border-radius: 9px;
  background: #fbfcfe; color: #17324d; border: 1px solid rgba(23, 50, 77, .22);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .35);
  font: 400 13px/1.2 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  display: none;
}
.menu.open { display: block; }
.menu button { display: block; width: 100%; padding: 8px 12px; border-radius: 6px; cursor: default; }
.menu button:hover, .menu button:focus-visible { background: #dceafb; outline: none; }
.menu hr { border: 0; border-top: 1px solid rgba(23, 50, 77, .12); margin: 4px 2px; }
/* The format panel: frosted glass over the video (what is behind it shows through, blurred),
   light lines on a dark tint, so it reads over a bright picture and a dark one alike. */
.panel {
  position: absolute; width: 252px; padding: 8px; border-radius: 16px;
  background: linear-gradient(155deg, rgba(255, 255, 255, .20), rgba(255, 255, 255, .05) 60%);
  background-color: rgba(16, 20, 30, .52);
  -webkit-backdrop-filter: blur(22px) saturate(170%); backdrop-filter: blur(22px) saturate(170%);
  border: 1px solid rgba(255, 255, 255, .26);
  box-shadow: 0 18px 48px rgba(0, 0, 0, .45), inset 0 1px 0 rgba(255, 255, 255, .32);
  color: #f4f7fb; font: 500 13px/1.2 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  display: none; opacity: 0; transform: translateY(-4px) scale(.98);
  transition: opacity .16s ease-out, transform .16s ease-out;
}
.panel.open { display: block; }
.panel.open.in { opacity: 1; transform: none; }
.panel .head {
  display: flex; align-items: center; gap: 8px; padding: 4px 6px 8px;
  font: 600 13px/1 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: #fff;
}
.panel .head img { width: 18px; height: 18px; }
.panel h3 {
  all: unset; display: block; padding: 8px 6px 6px;
  font: 600 10.5px/1 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  letter-spacing: .08em; text-transform: uppercase; color: rgba(255, 255, 255, .66);
}
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.panel .fmt {
  display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 7px 10px;
  border-radius: 10px; background: rgba(255, 255, 255, .08); border: 1px solid rgba(255, 255, 255, .10);
  transition: background .12s, border-color .12s, transform .12s;
}
.panel .fmt:hover, .panel .fmt:focus-visible {
  background: rgba(110, 165, 255, .32); border-color: rgba(170, 205, 255, .6); outline: none;
}
.panel .fmt:active { transform: scale(.97); }
.panel [hidden] { display: none; }
/* The video's qualities, being asked for: two empty places that breathe. */
.panel .wait { height: 44px; border-radius: 10px; background: rgba(255, 255, 255, .10); animation: mynox-wait .9s ease-in-out infinite alternate; }
@keyframes mynox-wait { from { opacity: 1; } to { opacity: .35; } }
.panel .fmt b { font-weight: 650; font-size: 13px; color: #fff; }
.panel .fmt small { font-size: 11px; color: rgba(255, 255, 255, .64); }
.panel .wide { grid-column: 1 / -1; flex-direction: row; justify-content: space-between; align-items: center; }
.panel .foot { margin-top: 8px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, .14); }
.panel .window { width: 100%; padding: 7px 8px; border-radius: 8px; color: rgba(255, 255, 255, .86); }
.panel .window:hover, .panel .window:focus-visible { background: rgba(255, 255, 255, .12); outline: none; }
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .panel { background-color: rgba(22, 26, 36, .95); }
}
@media (prefers-reduced-motion: reduce) {
  .pill, .panel { transition: none; transform: none; }
  .pill.busy .go img { animation: none; opacity: .6; }
  .panel .wait { animation: none; }
}
`;
  // A constructed sheet: a page whose Content-Security-Policy refuses inline styles can't strip
  // it (Firefox applies the page's policy to what a content script adds).
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
  } catch {
    const style = document.createElement("style");
    style.textContent = CSS;
    shadow.appendChild(style);
  }
  shadow.innerHTML += `
<div class="pill" part="pill">
  <button class="go" type="button">
    <img alt="" draggable="false">
    <span class="label"></span>
  </button>
  <button class="more" type="button" aria-haspopup="menu" aria-expanded="false">
    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3"/></svg>
  </button>
</div>
<div class="menu" role="menu">
  <button role="menuitem" data-act="download"></button>
  <hr>
  <button role="menuitem" data-act="hide"></button>
  <button role="menuitem" data-act="never"></button>
  <hr>
  <button role="menuitem" data-act="settings"></button>
</div>
<div class="panel" role="menu">
  <div class="head"><img alt="" draggable="false"><span></span></div>
  <h3 class="h-video"></h3>
  <div class="grid g-video"></div>
  <h3 class="h-audio"></h3>
  <div class="grid g-audio"></div>
  <div class="foot"><button class="window" role="menuitem" type="button" data-act="window"></button></div>
</div>`;
  shadow.querySelector(".go img").src = LOGO;
  shadow.querySelector(".panel .head img").src = LOGO;
  const panel = shadow.querySelector(".panel");
  panel.querySelector(".head span").textContent = t("video_panel");
  panel.querySelector(".h-video").textContent = t("video_panel_video");
  panel.querySelector(".h-audio").textContent = t("video_panel_audio");
  panel.querySelector(".window").textContent = t("video_panel_window");
  // Each format a button: its name, and a smaller line under it (the "best" one across the panel).
  for (const [kind, rows] of Object.entries(FORMATS)) {
    const grid = panel.querySelector(`.g-${kind}`);
    for (const [key, name, note] of rows) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = key === "best" ? "fmt wide" : "fmt";
      b.setAttribute("role", "menuitem");
      b.dataset.fmt = key;
      const strong = document.createElement("b");
      strong.textContent =
        name ?? (key === "best" ? t("video_panel_best") : t("video_panel_original"));
      const small = document.createElement("small");
      small.textContent = note ?? t("video_panel_original_note");
      b.append(strong, small);
      grid.appendChild(b);
    }
  }
  const videoGrid = panel.querySelector(".g-video");
  for (let i = 0; i < 2; i += 1) {
    const wait = document.createElement("div");
    wait.className = "wait";
    videoGrid.appendChild(wait);
  }
  const pill = shadow.querySelector(".pill");
  const go = shadow.querySelector(".go");
  const label = shadow.querySelector(".label");
  const more = shadow.querySelector(".more");
  const menu = shadow.querySelector(".menu");
  const item = (act) => menu.querySelector(`[data-act="${act}"]`);
  pill.dir = ext.i18n.getMessage("@@bidi_dir") || "ltr";
  menu.dir = pill.dir;
  panel.dir = pill.dir;
  go.setAttribute("aria-haspopup", "menu");
  go.setAttribute("aria-expanded", "false");
  const idleLabel = t("video_download");
  label.textContent = idleLabel;
  go.title = `${idleLabel} — ${t("video_drag")}`;
  go.setAttribute("aria-label", idleLabel);
  more.title = t("video_more");
  more.setAttribute("aria-label", t("video_more"));
  item("download").textContent = idleLabel;
  item("hide").textContent = t("video_hide_here");
  item("never").textContent = ext.i18n.getMessage("video_never_site", [host]) || `Never on ${host}`;
  item("settings").textContent = t("video_settings");

  // ---- which video ----------------------------------------------------------------------------
  const videos = document.getElementsByTagName("video");
  const audios = document.getElementsByTagName("audio");

  // Videos inside open shadow roots (players built as web components), looked for again every
  // few seconds at most.
  let shadowed = [];
  let shadowedAt = 0;
  function shadowVideos() {
    if (Date.now() - shadowedAt < 3000) return shadowed;
    shadowedAt = Date.now();
    const found = [];
    const walk = (root, depth) => {
      if (depth > 4) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      for (let n = w.nextNode(), seen = 0; n && seen < 20000; n = w.nextNode(), seen++) {
        if (n.shadowRoot) {
          found.push(...n.shadowRoot.querySelectorAll("video"));
          walk(n.shadowRoot, depth + 1);
        }
      }
    };
    walk(document.documentElement, 0);
    shadowed = found;
    return found;
  }

  function eligible(v) {
    if (!v.isConnected || isDismissed(v)) return false;
    const r = v.getBoundingClientRect();
    const audio = v instanceof HTMLAudioElement;
    if (audio ? !v.controls || r.width < MIN_W || r.height < MIN_AUDIO_H : r.width < MIN_W || r.height < MIN_H) {
      return false;
    }
    // A short muted loop without controls: a moving picture, not something to save.
    if (v.muted && v.loop && !v.controls && !(v.duration > CLIP_S)) return false;
    const s = getComputedStyle(v);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
  }

  // The topmost eligible video under (x, y): players lay their controls over the video, so the
  // video itself rarely gets the pointer's events.
  function videoAt(x, y) {
    let best = null;
    for (const v of [...videos, ...audios, ...shadowVideos()]) {
      const r = v.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || !eligible(v)) continue;
      if (!best || r.width * r.height < best.r.width * best.r.height) best = { v, r };
    }
    return best && best.v;
  }

  // ---- placing it -------------------------------------------------------------------------
  // `place` is where it sits in the room the video leaves around it: x and y from 0 to 1, one of
  // them 0 or 1 (on an edge).
  function rects() {
    const r = held ? held.r : (lastRect = video.getBoundingClientRect());
    const w = pill.offsetWidth || 150;
    const h = pill.offsetHeight || 32;
    return { r, w, h, roomX: Math.max(0, r.width - w - 2 * INSET), roomY: Math.max(0, r.height - h - 2 * INSET) };
  }

  // Is a control of the page under this spot (a viewport rectangle)? What counts is something
  // on top of the video that the user clicks and that is much smaller than the video: a button,
  // a small link, a watch-later or menu button on a preview (#421); a link or layer over the
  // whole video isn't one. On the video itself, and below it, is nothing to cover.
  function onControl(b, video, videoRect) {
    const area = (x) => Math.max(0, x.width) * Math.max(0, x.height);
    const small = (el) => area(el.getBoundingClientRect()) < area(videoRect) / 5;
    const points = [
      [(b.left + b.right) / 2, (b.top + b.bottom) / 2],
      [b.left + 4, b.top + 4],
      [b.right - 4, b.top + 4],
      [b.left + 4, b.bottom - 4],
      [b.right - 4, b.bottom - 4],
    ];
    for (const [x, y] of points) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (el === root) continue;
        if (el === video || el.contains(video)) break;
        const control = el.closest("button, [role=button], a[href], input, select, [onclick]");
        if (control && !control.contains(video) && small(control)) return true;
        if (small(el) && getComputedStyle(el).cursor === "pointer") return true;
      }
    }
    return false;
  }

  // Where it goes now: the place the user gave it, else the default corner, or the next corner
  // free of the page's own controls (a thumbnail's watch-later button at the top right, #421).
  // Over the same video it only ever goes on to the next corner, never back to one it left: a
  // hover-to-play preview (YouTube's thumbnails, #560) shows its sound and captions buttons while
  // the pointer is over the video and hides them as the pointer reaches the button, so going back
  // when they hide, then away again when they show, kept the button jumping from under the pointer.
  const CORNERS = [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
  function spot(r, w, h, roomX, roomY) {
    if (chosen) return place;
    const now = Date.now();
    const same = auto.v === video;
    if (same && now - auto.t < AUTO_MS) return auto.at;
    const order = [place, ...CORNERS];
    const from = same ? Math.max(0, order.indexOf(auto.at)) : 0;
    let at = same ? auto.at : place;
    for (const c of order.slice(from)) {
      const left = r.left + INSET + c.x * roomX;
      const top = r.top + INSET + c.y * roomY;
      if (!onControl({ left, top, right: left + w, bottom: top + h }, video, r)) {
        at = c;
        break;
      }
    }
    auto = { v: video, at, t: now };
    return at;
  }

  function position() {
    if (!video) return;
    const { r, w, roomX, roomY } = rects();
    // The pointer on it (or its menu open): it stays where it is, whatever the video does
    // meanwhile. A preview that grows while the pointer is over it and shrinks back when the
    // pointer goes (#560) would otherwise take the button from under the pointer.
    if (!dragging && pinned && pinned.v === video && (opened() || root.matches(":hover"))) {
      placePopups(pinned.top, pinned.left, w);
      return;
    }
    // A narrow video gets the icon only.
    pill.classList.toggle("compact", r.width < 360);
    // Held for a video gone (#503): where it was, not a corner found anew over what the page
    // shows there now.
    const at = dragging ? dragging.at : held && !chosen ? held.at : spot(r, w, pill.offsetHeight || 32, roomX, roomY);
    const left = r.left + INSET + at.x * roomX;
    // In the part of the video on screen: one scrolled half out keeps its button in view.
    const h = pill.offsetHeight || 32;
    const visTop = Math.max(r.top, 0) + INSET;
    const visBottom = Math.min(r.bottom, innerHeight) - INSET - h;
    const top = Math.min(Math.max(r.top + INSET + at.y * roomY, visTop), Math.max(visTop, visBottom));
    root.style.setProperty("transform", `translate(${Math.round(left)}px, ${Math.round(top)}px)`, "important");
    pinned = { v: video, left, top };
    placePopups(top, left, w);
  }

  // The menu and the panel open below the button, or above it where the window has more room
  // there; aligned with whichever of its sides is nearer the video's middle, and kept inside the
  // window.
  function placePopup(el, top, left, w) {
    const h = el.offsetHeight;
    const below = top + 36 + h < innerHeight || top < innerHeight - top - 36;
    el.style.top = below ? "36px" : `${-h - 4}px`;
    const { r } = rects();
    const rightHalf = left + w / 2 > r.left + r.width / 2;
    const pw = el.offsetWidth;
    // Its left edge in the window, then how far it must move to stay in it.
    const at = rightHalf ? left + w - pw : left;
    const shift = Math.min(0, innerWidth - 8 - (at + pw)) + Math.max(0, 8 - at);
    el.style.left = rightHalf ? "" : `${shift}px`;
    el.style.right = rightHalf ? `${-shift}px` : "";
  }

  function placePopups(top, left, w) {
    if (menuOpen) placePopup(menu, top, left, w);
    if (panelOpen) placePopup(panel, top, left, w);
  }

  // Snap a free spot (fractions, after a drag) to the nearest edge.
  function snap(at) {
    const d = { left: at.x, right: 1 - at.x, top: at.y, bottom: 1 - at.y };
    const edge = Object.keys(d).reduce((a, b) => (d[a] <= d[b] ? a : b));
    // Along the edge it stays where it was dropped, but close to a corner it goes into it.
    const c = (n) => (n < 0.08 ? 0 : n > 0.92 ? 1 : n);
    if (edge === "left") return { x: 0, y: c(at.y) };
    if (edge === "right") return { x: 1, y: c(at.y) };
    if (edge === "top") return { x: c(at.x), y: 0 };
    return { x: c(at.x), y: 1 };
  }

  // ---- showing and hiding ---------------------------------------------------------------------
  function attach() {
    // Over the video in fullscreen: inside the fullscreen element (a fullscreen <video> itself
    // can't hold it: then it hides).
    const fs = document.fullscreenElement;
    const parent = fs && fs !== video && fs.contains(video) ? fs : document.documentElement;
    if (root.parentNode !== parent) parent.appendChild(root);
    return !(fs && (fs === video || !fs.contains(video)));
  }

  function show(v) {
    if (video !== v) {
      video = v;
      held = null;
      closeMenu();
      closePanel();
    }
    if (!attach()) return hide(true);
    root.style.setProperty("display", "block", "important");
    position();
    if (!pill.classList.contains("shown")) requestAnimationFrame(() => pill.classList.add("shown"));
    if (!raf) raf = requestAnimationFrame(tick);
  }

  // `now`: at once and whatever has the focus (dismissed, the video gone).
  function hide(now) {
    if (!now && (opened() || dragging || keyboardOn())) return;
    pinned = null;
    if (now) {
      held = null;
      closeMenu();
      closePanel();
      shadow.activeElement?.blur();
    }
    pill.classList.remove("shown");
    cancelAnimationFrame(raf);
    raf = 0;
    const was = video;
    setTimeout(() => {
      if (!pill.classList.contains("shown") && video === was) root.style.setProperty("display", "none", "important");
    }, now || reduced ? 0 : 180);
  }

  // What the button sends for `v` (its rectangle `r`): see `download`.
  function describe(v, r) {
    return {
      drm: Boolean(v.mediaKeys),
      src: /^https?:/i.test(v.currentSrc || "") ? v.currentSrc : "",
      url: videoPage(v),
      // The middle of the video: where the background asks the page's own player what it plays.
      at: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
    };
  }

  // The video just went from under the button (#503): what it was, kept. What was taken as the
  // pointer reached the button, when that was a moment ago; else the video as it is now.
  function hold() {
    const now = Date.now();
    const d = entered && entered.v === video && now - entered.t < 1000 ? entered.d : describe(video, lastRect);
    return { r: lastRect, at: chosen ? place : (auto.v === video && auto.at) || place, d, since: now };
  }

  // While shown: follow the video (scrolling, layout) and fade when the pointer rests.
  function tick() {
    raf = 0;
    if (!video) return hide(true);
    const onButton = root.matches(":hover");
    if (!video.isConnected || !eligible(video)) {
      if (!held && lastRect && !isDismissed(video)) held = hold();
      const r = held && held.r;
      const over =
        r && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
      if (!held || !(onButton || opened() || dragging || keyboardOn() || (over && Date.now() - held.since < HOLD_MS))) {
        const was = held;
        held = null;
        video = null;
        // Left after it was held: it fades, as when the pointer leaves a video.
        return was ? hide() : hide(true);
      }
      position();
      raf = requestAnimationFrame(tick);
      return;
    }
    held = null;
    const r = video.getBoundingClientRect();
    const over =
      pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom;
    if (!busy && !onButton && !opened() && !dragging && !keyboardOn() && (!over || Date.now() - lastMove > IDLE_MS)) {
      return hide();
    }
    position();
    raf = requestAnimationFrame(tick);
  }

  // At most one look per frame, however fast the pointer moves.
  function onMove(e) {
    pointer = { x: e.clientX, y: e.clientY };
    lastMove = Date.now();
    if (!scan) scan = requestAnimationFrame(look);
  }

  function look() {
    scan = 0;
    if (dragging || never || (allowed === false && answered())) return;
    const v = videoAt(pointer.x, pointer.y);
    if (!v) return;
    if (!answered()) return void ask().then(() => allowed && look());
    show(v);
  }

  // One question at a time; while it is out, the button waits for its answer.
  function ask() {
    if (never) {
      allowed = false;
      return Promise.resolve();
    }
    if (answered()) return Promise.resolve();
    asking = asking || send({ type: "panel" }).then(async (r) => {
      allowed = !never && Boolean(r && r.on);
      askedAt = Date.now();
      // Switched off meanwhile: gone now, unless the menu or a drag has it in hand.
      if (!allowed && video && !opened() && !dragging) {
        video = null;
        hide(true);
      }
      if (allowed && !placed) {
        placed = true;
        try {
          const { positions } = await ext.storage.local.get({ positions: {} });
          if (positions[host]) {
            place = snap(positions[host]);
            chosen = true;
          }
        } catch {
          // Default spot.
        }
      }
    }).finally(() => (asking = null));
    return asking;
  }

  // ---- acting ---------------------------------------------------------------------------------
  // `format`: the panel's choice (FORMATS), downloaded at once by the app; none: its Download
  // video window opens, to choose there.
  async function download(format) {
    if (busy || !video) return;
    busy = true;
    // Working, at once: the app may take a moment to answer (it starts first when it was not
    // running), and a click that showed nothing looked lost.
    pill.classList.add("busy");
    try {
      closeMenu();
      closePanel();
      // Asked now, not kept: one <video> plays many videos at the same address (a feed's
      // previews). A video gone from under the button: what it played then (#503).
      const { drm, src, url, at } = held ? held.d : describe(video, video.getBoundingClientRect());
      // Encrypted (DRM): no tool can save it; say so rather than send it.
      if (drm) return flash("err", t("video_drm"));
      // A page that moved in place keeps its first page's og:title; its document title follows.
      const og = location.href === landedAt ? document.querySelector('meta[property="og:title"]')?.content : "";
      const title = (og || document.title || "").trim();
      const r = await send({ type: "video", src, title, url, at, ...(format ? { format } : {}) });
      if (r.gone) return;
      flash(r.ok ? "ok" : "err", t(r.ok ? "video_sent" : r.why === "options" ? "video_off" : r.why === "unnamed" ? "video_unnamed" : "video_failed"));
    } finally {
      busy = false;
      pill.classList.remove("busy");
    }
  }

  // A short confirmation on the button itself, then back to normal.
  function flash(kind, text) {
    flashing = true;
    pill.classList.remove("ok", "err");
    pill.classList.add(kind);
    label.textContent = text;
    lastMove = Date.now();
    position();
    setTimeout(() => {
      flashing = false;
      pill.classList.remove(kind);
      label.textContent = idleLabel;
      if (video) position();
    }, 2200);
  }

  // The panel's qualities: the ones in `heights`, the video's own. Null: not known; then with
  // `waiting` the empty places show, else "Best quality" stands alone (More options… lists the
  // rest). `sound` false: a video without any.
  function showFormats(heights, waiting, sound = true) {
    const focused = shadow.activeElement;
    for (const b of videoGrid.querySelectorAll(".fmt")) {
      const h = Number(b.dataset.fmt);
      b.hidden = Boolean(h) && !(heights && heights.includes(h));
    }
    for (const w of videoGrid.querySelectorAll(".wait")) w.hidden = !(waiting && !heights);
    videoGrid.setAttribute("aria-busy", String(Boolean(waiting && !heights)));
    for (const e of [panel.querySelector(".h-audio"), panel.querySelector(".g-audio")]) e.hidden = !sound;
    // A focused button that went leaves the focus to the first one.
    if (panelOpen && focused && panel.contains(focused) && focused.closest("[hidden]")) panel.querySelector(".fmt").focus({ preventScroll: true });
    if (panelOpen) position();
  }

  // Ask which qualities the video has, as the panel opens over it: the page's own player at once,
  // and the app, whose look-up has the last word (and serves the download picked meanwhile).
  let panelAsk = 0;
  function askFormats() {
    const mine = (panelAsk += 1);
    showFormats(null, Boolean(video || held));
    if (!video && !held) return;
    const { drm, src, url, at } = held ? held.d : describe(video, video.getBoundingClientRect());
    if (drm) return showFormats(null, false);
    let quick = null;
    let answered = false;
    const current = () => panelOpen && mine === panelAsk;
    send({ type: "formats", quick: true, src, url, at }).then((r) => {
      quick = (r && r.heights) || null;
      if (current() && quick && !answered) showFormats(quick, false);
    });
    send({ type: "formats", src, url, at }).then((r) => {
      answered = Boolean(r && r.heights);
      if (!current()) return;
      if (answered) showFormats(r.heights, false, r.sound);
      else showFormats(quick, false);
    });
  }

  // The first format takes the focus, as a menu's first item does: the arrows, Enter and
  // Escape work at once, after a click too.
  function openPanel() {
    closeMenu();
    panelOpen = true;
    panel.classList.add("open");
    go.setAttribute("aria-expanded", "true");
    askFormats();
    position();
    requestAnimationFrame(() => panelOpen && panel.classList.add("in"));
    panel.querySelector(".fmt").focus({ preventScroll: true });
  }

  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    panel.classList.remove("open", "in");
    go.setAttribute("aria-expanded", "false");
    // A format clicked keeps no focus behind: a focused button keeps the button on screen.
    if (panel.contains(shadow.activeElement)) shadow.activeElement.blur();
  }

  const togglePanel = () => (panelOpen ? closePanel() : openPanel());

  function openMenu() {
    closePanel();
    menuOpen = true;
    menu.classList.add("open");
    more.setAttribute("aria-expanded", "true");
    position();
    menu.querySelector("button").focus();
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    menu.classList.remove("open");
    more.setAttribute("aria-expanded", "false");
  }

  menu.addEventListener("click", (e) => {
    if (!e.isTrusted) return;
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act) run(act);
  });

  // A format: downloaded in it at once. "More options…": the app's window, as before the panel.
  panel.addEventListener("click", (e) => {
    if (!e.isTrusted) return;
    const fmt = e.target.closest("[data-fmt]")?.dataset.fmt;
    if (fmt) return void download(fmt);
    if (e.target.closest("[data-act=window]")) download();
  });

  async function run(act) {
    if (act === "download") return download();
    closeMenu();
    if (act === "hide") {
      held = null;
      dismissed.add(video);
      if (video.currentSrc) dismissedSrc.add(video.currentSrc);
      video = null;
      return hide(true);
    }
    if (act === "never") {
      never = true;
      allowed = false;
      video = null;
      hide(true);
      return send({ type: "hide-site" });
    }
    if (act === "settings") send({ type: "options" });
  }

  more.addEventListener("click", () => (menuOpen ? closeMenu() : openMenu()));

  // The pointer reached the button: what the video plays now, kept in case the page stops it for
  // that (a hover-to-play preview, #503).
  root.addEventListener("pointerenter", () => {
    if (video && !held && video.isConnected && eligible(video)) {
      entered = { v: video, d: describe(video, video.getBoundingClientRect()), t: Date.now() };
    }
  });

  // Keys: Escape closes the menu, arrows move through it.
  shadow.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panelOpen) {
      closePanel();
      go.focus();
      e.stopPropagation();
    } else if (panelOpen && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      const items = [...panel.querySelectorAll("button")].filter((b) => !b.closest("[hidden]"));
      const i = items.indexOf(shadow.activeElement);
      const back = e.key === "ArrowUp" || e.key === (panel.dir === "rtl" ? "ArrowRight" : "ArrowLeft");
      items[(Math.max(i, 0) + (back ? items.length - 1 : 1)) % items.length].focus();
      e.preventDefault();
    } else if (e.key === "Escape" && menuOpen) {
      closeMenu();
      more.focus();
      e.stopPropagation();
    } else if (menuOpen && (e.key === "Enter" || e.key === " ") && menu.contains(shadow.activeElement)) {
      // The focused command, whatever the browser does with a key on a button.
      run(shadow.activeElement.dataset.act);
      e.preventDefault();
    } else if (menuOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      const items = [...menu.querySelectorAll("button")];
      const i = items.indexOf(shadow.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
      e.preventDefault();
    }
  });

  // The main part: a click downloads, a drag moves it (and is not a click).
  // Only the user's own clicks and keys (never events a page script makes up).
  go.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !video || !e.isTrusted) return;
    const { r, roomX, roomY } = rects();
    dragging = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      // Where in the button it was taken.
      dx: e.clientX - (r.left + INSET + (chosen ? place : auto.at || place).x * roomX),
      dy: e.clientY - (r.top + INSET + (chosen ? place : auto.at || place).y * roomY),
      at: chosen ? place : auto.at || place,
      moved: false,
    };
    go.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  go.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    if (!dragging.moved && Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) < DRAG_PX) return;
    if (!dragging.moved) {
      dragging.moved = true;
      closeMenu();
      pill.classList.add("dragging");
    }
    const { r, roomX, roomY } = rects();
    const c = (n) => Math.min(1, Math.max(0, n));
    dragging.at = {
      x: roomX ? c((e.clientX - dragging.dx - r.left - INSET) / roomX) : 0,
      y: roomY ? c((e.clientY - dragging.dy - r.top - INSET) / roomY) : 0,
    };
    position();
  });
  const endDrag = (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const d = dragging;
    dragging = null;
    pill.classList.remove("dragging");
    if (!d.moved) {
      if (e.type === "pointerup") togglePanel();
      return;
    }
    place = snap(d.at);
    chosen = true;
    // It snaps to its corner although the pointer is still on it (#560's pin is for a video
    // that changes under a still pointer, not for the user's own move).
    pinned = null;
    position();
    lastMove = Date.now();
    // Remembered per site, not in a private window (it would keep the site's name), and the
    // 200 sites used last only.
    if (ext.extension?.inIncognitoContext) return;
    try {
      ext.storage.local
        .get({ positions: {} })
        .then(({ positions }) => {
          delete positions[host];
          positions[host] = place;
          const sites = Object.keys(positions);
          for (const s of sites.slice(0, Math.max(0, sites.length - 200))) delete positions[s];
          return ext.storage.local.set({ positions });
        })
        .catch(() => {});
    } catch {
      teardown();
    }
  };
  go.addEventListener("pointerup", endDrag);
  go.addEventListener("pointercancel", endDrag);
  // Keyboard: Enter / Space (a real button's click without a pointer).
  go.addEventListener("click", (e) => {
    if (e.detail === 0 && e.isTrusted) togglePanel();
  });

  // ---- wiring -----------------------------------------------------------------------------------
  // The extension updated or removed under this page: the button and its listeners go (a fresh
  // copy of this script comes with the new extension).
  function teardown() {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(scan);
    removeEventListener("pointermove", onMove, true);
    removeEventListener("keydown", onTab, true);
    root.remove();
    never = true;
    allowed = false;
    video = null;
  }
  globalThis.__mynoxVideoButton = { alive: () => Boolean(ext.runtime?.id), teardown };
  addEventListener("pointermove", onMove, { capture: true, passive: true });
  addEventListener("pointerdown", (e) => {
    if (opened() && !e.composedPath().includes(root)) {
      closeMenu();
      closePanel();
    }
  }, { capture: true, passive: true });
  // A video with the keyboard's focus, or a player around one (its controls), gets the button
  // too, kept while the focus stays there; Tab goes from there to the button.
  addEventListener("focusin", (e) => {
    if (!(e.target instanceof Element) || e.composedPath().includes(root)) return;
    const t = e.target;
    const v =
      t instanceof HTMLMediaElement ? t : [...t.querySelectorAll("video, audio")].find(eligible) || null;
    if (!v || !eligible(v)) return;
    focusedPlayer = t;
    ask().then(() => {
      if (!allowed) return;
      lastMove = Date.now();
      show(v);
    });
  }, true);
  // Tab on the focused player moves into the button first; Tab from the button goes back to
  // the player and on from there (its own controls next), as if the button sat at its start.
  let tabOn = 0;
  function onTab(e) {
    if (e.key !== "Tab" || e.shiftKey) return;
    // The Tab that just left the button: on from the player, as the browser goes.
    if (Date.now() - tabOn < 100) {
      tabOn = 0;
      return;
    }
    if (video && playerFocused() && root.style.getPropertyValue("display") === "block") {
      go.focus();
      e.preventDefault();
    }
  }
  addEventListener("keydown", onTab, true);
  go.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.shiftKey && focusedPlayer && focusedPlayer.isConnected) {
      tabOn = Date.now();
      focusedPlayer.focus();
    }
  });
  // Into or out of fullscreen: a shown button moves into (or out of) the fullscreen element. A
  // hidden one stays hidden until the pointer moves, as the player's own controls do.
  document.addEventListener("fullscreenchange", () => {
    closeMenu();
    closePanel();
    if (video && pill.classList.contains("shown")) show(video);
  });
  addEventListener("keydown", () => (lastKey = Date.now()), { capture: true, passive: true });
  addEventListener("blur", () => hide());
})();
