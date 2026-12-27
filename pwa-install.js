(() => {
  "use strict";

  const base = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  const url = (path) => new URL(path, base).href;
  const KEY = "jp-garderobe-install-dismissed-at";
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const standaloneQuery = window.matchMedia("(display-mode: standalone)");
  let deferredPrompt = null;
  let dismissedAt = Number(read(KEY)) || 0;
  let installed = false;
  let host, root, dialogHost, dialog, dialogRoot;
  let lastFocus = null;
  let scheduled = false;

  function read(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (_) {}
  }
  function isStandalone() {
    return standaloneQuery.matches || window.navigator.standalone === true;
  }
  function isDismissed() {
    const elapsed = Date.now() - dismissedAt;
    return dismissedAt > 0 && elapsed >= 0 && elapsed < WEEK;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  if ("serviceWorker" in navigator) {
    const register = () => {
      navigator.serviceWorker.register(url("./sw.js"), {
        scope: url("./"),
        updateViaCache: "none"
      }).catch((error) => console.warn("Offlinefunktionen kunne ikke startes.", error));
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installed = false;
    render();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    closeSheet();
    render();
  });

  const common = `
    :host { display:block; color:#14110f; font-family:Manrope,"Segoe UI",sans-serif; }
    :host([hidden]) { display:none !important; }
    * { box-sizing:border-box; }
    button { font:inherit; color:inherit; cursor:pointer; -webkit-tap-highlight-color:transparent; }
    button:focus-visible { outline:2px solid #14110f; outline-offset:2px; }
    .pill { display:inline-flex; align-items:center; min-height:34px; border:1px solid rgba(198,167,110,.85); border-radius:999px; background:#fffdfc; box-shadow:0 4px 14px rgba(48,32,24,.04); }
    .save { display:inline-flex; align-items:center; gap:6px; min-height:32px; padding:0 5px 0 11px; border:0; background:none; font-size:12px; font-weight:600; white-space:nowrap; border-radius:999px; }
    .save svg { width:14px; height:14px; flex:none; }
    .dismiss { display:grid; place-items:center; width:32px; height:32px; padding:0; border:0; background:none; color:#6f675f; border-radius:999px; font-size:19px; line-height:1; }
    .reopen { min-height:32px; padding:0 2px; border:0; background:none; color:#6f675f; font-size:12px; text-decoration:underline; text-underline-offset:3px; white-space:nowrap; }
    dialog { position:fixed; inset:auto 0 0 0; margin:0 auto; width:min(520px,100%); max-width:100%; max-height:calc(100dvh - 16px); overflow:auto; border:1px solid rgba(20,17,15,.1); border-bottom:0; border-radius:26px 26px 0 0; padding:12px 22px calc(22px + env(safe-area-inset-bottom)); background:#fffdfc; color:#14110f; box-shadow:0 -16px 50px rgba(48,32,24,.18); }
    dialog::backdrop { background:rgba(20,17,15,.43); }
    .handle { width:40px; height:4px; border-radius:4px; background:rgba(20,17,15,.15); margin:0 auto 12px; }
    .head { display:flex; align-items:center; gap:14px; }
    .head img { display:block; width:58px; height:58px; border-radius:14px; flex:none; }
    .titles { flex:1; min-width:0; }
    .eyebrow { margin:0 0 3px; color:#6f675f; font-size:10px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; }
    h2 { margin:0; font-family:"Cormorant Garamond",Georgia,serif; font-size:31px; line-height:1; font-weight:600; letter-spacing:-.02em; }
    .close { align-self:flex-start; display:grid; place-items:center; width:40px; height:40px; margin:-4px -8px 0 0; padding:0; border:1px solid rgba(20,17,15,.1); border-radius:50%; background:#fff; font-size:24px; line-height:1; }
    .intro { margin:16px 0 0; color:#6f675f; font-size:14px; line-height:1.5; }
    ol { list-style:none; padding:0; margin:20px 0; display:grid; gap:10px; }
    li { display:flex; align-items:center; gap:12px; padding:14px; border:1px solid rgba(20,17,15,.1); border-radius:16px; background:#fbf6f4; font-size:14px; line-height:1.5; }
    .num { display:grid; place-items:center; flex:none; width:28px; height:28px; border-radius:50%; background:#14110f; color:#fbf6f4; font-size:12px; font-weight:600; }
    .share { display:inline-block; vertical-align:-4px; width:19px; height:19px; margin:0 2px; }
    .done { width:100%; min-height:48px; border:0; border-radius:999px; background:#14110f; color:#fff; font-size:14px; font-weight:600; }
    @media (min-width:700px) { dialog { inset:0; margin:auto; height:fit-content; border-bottom:1px solid rgba(20,17,15,.1); border-radius:26px; } }
    @media (prefers-reduced-motion:no-preference) {
      dialog[open] { animation:rise .2s ease-out; }
      @keyframes rise { from { transform:translateY(18px); opacity:0; } to { transform:none; opacity:1; } }
    }
  `;

  const shareIcon = '<svg class="share" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4"/><path d="M8 10H5v11h14V10h-3"/></svg>';

  function render() {
    if (!host) return;
    const hidden = isStandalone() || installed;
    host.hidden = hidden;
    if (hidden) {
      root.innerHTML = "";
      closeSheet();
      return;
    }
    const state = isDismissed() ? "dismissed" : "visible";
    if (host.dataset.state !== state || !root.querySelector("button")) {
      host.dataset.state = state;
      root.innerHTML = '<style>' + common + '</style>' + (state === "dismissed"
        ? '<button class="reopen" type="button" aria-haspopup="dialog">Gem som app</button>'
        : '<div class="pill"><button class="save" type="button" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7m-3-3 3 3 3-3M10.5 18h3"/></svg>Gem som app</button><button class="dismiss" type="button" aria-label="Skjul i 7 dage" title="Skjul i 7 dage">×</button></div>');
      root.querySelector(state === "dismissed" ? ".reopen" : ".save").addEventListener("click", install);
      const dismiss = root.querySelector(".dismiss");
      if (dismiss) dismiss.addEventListener("click", () => {
        dismissedAt = Date.now();
        write(KEY, String(dismissedAt));
        render();
        const reopen = root.querySelector(".reopen");
        if (reopen) reopen.focus({ preventScroll:true });
      });
    }
    mount();
  }

  function mount() {
    if (!host || host.hidden) return;
    const header = document.querySelector("#root .topbar");
    if (header) {
      if (host.parentNode !== header) header.appendChild(host);
      host.classList.add("jp-inline");
      const title = header.querySelector("h1");
      if (title) {
        const range = document.createRange();
        range.selectNodeContents(title);
        const t = range.getBoundingClientRect();
        const h = host.getBoundingClientRect();
        const hr = header.getBoundingClientRect();
        host.style.top = Math.max(0, t.top + t.height / 2 - hr.top - h.height / 2) + "px";
        const p = host.getBoundingClientRect();
        if (p.left < t.right + 8) {
          host.classList.remove("jp-inline");
          host.style.top = "";
        }
      }
    } else {
      host.classList.remove("jp-inline");
      host.style.top = "";
      const rootEl = document.getElementById("root");
      if (rootEl && host.parentNode !== document.body) document.body.insertBefore(host, rootEl);
    }
  }

  async function install() {
    if (deferredPrompt) {
      const prompt = deferredPrompt;
      deferredPrompt = null;
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          installed = true;
          render();
        }
        return;
      } catch (_) {
        // Show manual instructions if the native prompt is unavailable.
      }
    }
    openSheet();
  }

  function openSheet() {
    if (isStandalone() || !dialog || dialog.open) return;
    lastFocus = root.activeElement;
    const ios = isIOS();
    const first = 'Tryk på <strong>Del-ikonet</strong> ' + shareIcon + ' (firkant med pil op) nederst i Safari.';
    let note = "";
    if (!ios) {
      note = '<p class="intro">I Chrome på Android kan du også åbne menuen med de tre prikker og vælge <strong>Føj til startskærm</strong> eller <strong>Installer app</strong>.</p>';
    }
    dialogRoot.innerHTML = '<style>' + common + '</style>' +
      '<div class="handle" aria-hidden="true"></div>' +
      '<div class="head"><img src="' + url("./icons/icon-192.png") + '" alt="" width="58" height="58">' +
      '<div class="titles"><p class="eyebrow">Jydepotten</p><h2 id="jp-install-title">Gem som app</h2></div>' +
      '<button class="close" type="button" aria-label="Luk">×</button></div>' +
      '<p class="intro">Hav din garderobe, dagens outfit og kundeklubben lige ved hånden på din hjemmeskærm.</p>' +
      '<ol><li><span class="num" aria-hidden="true">1</span><span>' + first + '</span></li>' +
      '<li><span class="num" aria-hidden="true">2</span><span>Vælg <strong>Føj til hjemmeskærm</strong> og tryk <strong>Tilføj</strong>.</span></li></ol>' +
      '<button class="done" type="button">Forstået</button>' + note;
    dialogRoot.querySelector(".close").addEventListener("click", closeSheet);
    dialogRoot.querySelector(".done").addEventListener("click", closeSheet);
    dialog.showModal();
    dialogRoot.querySelector(".close").focus({ preventScroll:true });
  }

  function closeSheet() {
    if (dialog && dialog.open) dialog.close();
  }

  function init() {
    const style = document.createElement("style");
    style.textContent = `
      #root .topbar:has(> #jp-pwa-install:not([hidden])) {
        flex-direction:row;
        flex-wrap:wrap;
        align-items:flex-end;
        justify-content:space-between;
        gap:6px 10px;
      }
      #jp-pwa-install { flex:0 0 auto; margin-left:auto; }
      #root .topbar:has(> #jp-pwa-install.jp-inline) { position:relative; }
      #root .topbar > #jp-pwa-install.jp-inline { position:absolute; right:0; width:max-content; margin:0; }
      body > #jp-pwa-install { width:min(1120px,100%); margin:0 auto; padding:calc(12px + env(safe-area-inset-top)) 16px 0; display:flex; justify-content:flex-end; }
      #jp-pwa-install[hidden] { display:none !important; }
      html.jp-standalone #root .app-shell {
        padding-top:calc(18px + env(safe-area-inset-top));
        padding-left:calc(16px + env(safe-area-inset-left));
        padding-right:calc(16px + env(safe-area-inset-right));
      }
      @media (min-width:860px) {
        html.jp-standalone #root .app-shell {
          padding-top:calc(28px + env(safe-area-inset-top));
          padding-left:calc(24px + env(safe-area-inset-left));
          padding-right:calc(24px + env(safe-area-inset-right));
        }
      }
    `;
    document.head.appendChild(style);

    host = document.createElement("div");
    host.id = "jp-pwa-install";
    root = host.attachShadow({ mode:"open" });

    dialogHost = document.createElement("div");
    dialogHost.id = "jp-pwa-dialog";
    const outer = dialogHost.attachShadow({ mode:"open" });
    dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Gem Min garderobe som app");
    const dialogStyle = document.createElement("style");
    dialogStyle.textContent = common;
    outer.append(dialogStyle, dialog);
    dialogRoot = document.createElement("div");
    dialog.appendChild(dialogRoot);
    document.body.appendChild(dialogHost);

    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom) closeSheet();
    });
    dialog.addEventListener("close", () => {
      if (!isStandalone() && lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll:true });
    });

    const updateMode = () => {
      document.documentElement.classList.toggle("jp-standalone", isStandalone());
      render();
    };
    if (standaloneQuery.addEventListener) standaloneQuery.addEventListener("change", updateMode);
    else if (standaloneQuery.addListener) standaloneQuery.addListener(updateMode);

    // Keep the control in the header when the app renders or changes tabs.
    const app = document.getElementById("root");
    if (app) {
      new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          mount();
        });
      }).observe(app, { childList:true, subtree:true });
    }
    window.addEventListener("pageshow", updateMode);
    window.addEventListener("resize", mount);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mount);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") updateMode();
    });
    updateMode();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();
})();
