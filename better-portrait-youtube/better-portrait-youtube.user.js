// ==UserScript==
// @name         Better Portrait - YouTube
// @namespace    better-portrait
// @version      0.1.1
// @author       S4ltF1sh
// @description  Portrait screens: move live chat below the video (in place of recommended videos), collapsible to show recommendations again; theater mode uses the full width.
// @match        https://www.youtube.com/*
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(() => {
  'use strict';

  // ===================== CONFIG =====================
  const CFG = {
    onlyPortrait: true,   // only active when the window is portrait (height > width). false = always on
    autoTheater: false,   // automatically switch to theater mode when the video has live chat
    minChatHeight: 420,   // minimum chat height (px)
    tickMs: 600,          // DOM check interval (YouTube is an SPA and keeps moving the chat frame around)
    debug: false,
  };
  // ====================================================

  const STORE_KEY = 'bp_yt_chat_collapsed';
  const log = (...a) => CFG.debug && console.log('[bp-yt]', ...a);
  const mq = window.matchMedia('(orientation: portrait)');
  const wantActive = () => !CFG.onlyPortrait || mq.matches;
  const isWatch = () => location.pathname === '/watch';
  const html = document.documentElement;

  GM_addStyle(`
    /* --- Single column: everything below the player spans the full width --- */
    html.bp-yt ytd-watch-flexy #columns {
      flex-direction: column !important;
      max-width: none !important;
      margin: 0 !important;
      padding: 0 24px !important;
      box-sizing: border-box !important;
    }
    html.bp-yt ytd-watch-flexy #primary {
      max-width: none !important;
      min-width: 0 !important;
      width: auto !important;
      margin: 0 !important;
      padding-right: 0 !important;
    }
    html.bp-yt ytd-watch-flexy #secondary {
      width: auto !important;
      max-width: none !important;
      min-width: 0 !important;
      margin: 0 !important;
      padding-left: 0 !important;
      padding-right: 0 !important;
    }

    /* --- Theater mode: drop the right-hand chat panel, full-width player --- */
    html.bp-yt ytd-watch-flexy #panels-full-bleed-container { display: none !important; }
    html.bp-yt ytd-watch-flexy[theater] #full-bleed-container,
    html.bp-yt ytd-watch-flexy[theater] #player-full-bleed-container {
      width: 100% !important;
      max-width: none !important;
      margin-right: 0 !important;
      padding-right: 0 !important;
    }
    html.bp-yt ytd-watch-flexy[fixed-panels] {
      margin-right: 0 !important;
      padding-right: 0 !important;
    }

    /* --- Chat dock --- */
    #bp-chat-dock { display: flex; flex-direction: column; margin: 12px 0 16px; }
    #bp-chat-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      width: 100%; padding: 10px 16px; border: 0; border-radius: 12px; cursor: pointer;
      background: var(--yt-spec-badge-chip-background, rgba(255,255,255,.1));
      color: var(--yt-spec-text-primary, #f1f1f1);
      font: 500 14px/20px Roboto, Arial, sans-serif;
    }
    #bp-chat-bar:hover { background: var(--yt-spec-button-chip-background-hover, rgba(255,255,255,.2)); }
    #bp-chat-bar .bp-label, #bp-chat-bar .bp-hint { display: inline-flex; align-items: center; gap: 8px; }
    #bp-chat-bar .bp-hint { gap: 4px; color: var(--yt-spec-text-secondary, #aaa); font-weight: 400; }
    #bp-chat-bar svg { width: 20px; height: 20px; flex: none; fill: currentColor; }
    #bp-chat-slot {
      height: var(--bp-chat-h, 70vh);
      margin-top: 8px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--yt-spec-10-percent-layer, rgba(255,255,255,.1));
    }
    #bp-chat-dock.bp-collapsed #bp-chat-slot { display: none; }
    #bp-chat-slot ytd-live-chat-frame {
      display: flex !important; flex-direction: column !important;
      position: static !important;
      width: 100% !important; height: 100% !important;
      min-height: 0 !important; max-height: none !important;
      margin: 0 !important; border: 0 !important; border-radius: 0 !important;
    }
    #bp-chat-slot ytd-live-chat-frame iframe { flex: 1 1 auto !important; height: 100% !important; }
    #bp-chat-slot ytd-live-chat-frame #show-hide-button { display: none !important; }

    /* Chat expanded -> hide recommended videos */
    html.bp-yt.bp-chat-open ytd-watch-flexy #related { display: none !important; }
  `);

  // Material Icons (Google, Apache 2.0) paths, 24x24 viewBox
  const ICON = {
    chat: 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z',
    expandLess: 'M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z',
    expandMore: 'M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z',
  };
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Built with DOM APIs (no innerHTML) because YouTube enforces Trusted Types
  function svgIcon(d) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }

  let dock = null, bar = null, slot = null, labelEl = null, hintEl = null, chevronPath = null;
  let home = null;            // where the chat was taken from, so it can be put back when disabled
  let collapsed = GM_getValue(STORE_KEY, false);
  let lastOn = false;
  let moveLog = [];
  let warnedLoop = false;
  let theaterDoneFor = null;

  const nudge = () => requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));

  function buildDock() {
    if (dock) return;
    dock = document.createElement('div');
    dock.id = 'bp-chat-dock';
    bar = document.createElement('button');
    bar.id = 'bp-chat-bar';
    bar.type = 'button';
    const label = document.createElement('span');
    label.className = 'bp-label';
    labelEl = document.createElement('span');
    label.append(svgIcon(ICON.chat), labelEl);
    const hint = document.createElement('span');
    hint.className = 'bp-hint';
    hintEl = document.createElement('span');
    const chevron = svgIcon(ICON.expandLess);
    chevronPath = chevron.firstChild;
    hint.append(hintEl, chevron);
    bar.append(label, hint);
    bar.addEventListener('click', () => {
      collapsed = !collapsed;
      GM_setValue(STORE_KEY, collapsed);
      render();
      updateHeight();
    });
    slot = document.createElement('div');
    slot.id = 'bp-chat-slot';
    dock.append(bar, slot);
  }

  function render() {
    if (!dock) return;
    dock.classList.toggle('bp-collapsed', collapsed);
    html.classList.toggle('bp-chat-open', dock.isConnected && !collapsed);
    labelEl.textContent = collapsed ? 'Live chat (collapsed)' : 'Live chat';
    hintEl.textContent = collapsed ? 'Show chat' : 'Collapse to see recommendations';
    chevronPath.setAttribute('d', collapsed ? ICON.expandMore : ICON.expandLess);
  }

  function canMove() {
    const now = Date.now();
    moveLog = moveLog.filter((t) => now - t < 15000);
    if (moveLog.length >= 6) {
      if (!warnedLoop) console.warn('[bp-yt] YouTube keeps moving the chat frame, pausing for 15s');
      warnedLoop = true;
      return false;
    }
    warnedLoop = false;
    moveLog.push(now);
    return true;
  }

  function expandNativeChat(chat) {
    if (!chat.hasAttribute('collapsed')) return;
    const btn = chat.querySelector('#show-hide-button button') || chat.querySelector('#show-hide-button');
    btn?.click();
  }

  function dockChat(flexy, chat) {
    buildDock();
    const related = flexy.querySelector('#related');
    if (related) {
      if (dock.nextElementSibling !== related) related.before(dock);
    } else {
      const parent = flexy.querySelector('#secondary-inner') || flexy.querySelector('#below');
      if (!parent) return;
      if (dock.parentElement !== parent) parent.append(dock);
    }
    if (chat.parentElement !== slot) {
      if (!canMove()) return;
      log('dock chat from', chat.parentElement);
      home = { parent: chat.parentElement, next: chat.nextSibling };
      slot.append(chat);
      expandNativeChat(chat);
      nudge();
    }
    render();
  }

  function undockChat(chat) {
    if (chat && slot && chat.parentElement === slot) {
      const fallback = document.querySelector('ytd-watch-flexy #chat-container');
      const parent = home?.parent?.isConnected ? home.parent : fallback;
      if (parent) {
        if (home?.next && home.next.parentNode === parent) parent.insertBefore(chat, home.next);
        else parent.append(chat);
        log('undock chat to', parent);
      }
      nudge();
    }
    if (dock?.isConnected) dock.remove();
    html.classList.remove('bp-chat-open');
  }

  function updateHeight() {
    if (!slot || !slot.isConnected || collapsed) return;
    const r = slot.getBoundingClientRect();
    if (!r.width) return;
    const top = r.top + window.scrollY;
    const mast = document.querySelector('#masthead-container')?.offsetHeight || 56;
    const maxH = window.innerHeight - mast - 16;
    // Fits in the first screen -> fill the remaining space; otherwise use nearly the whole viewport
    let h = top + CFG.minChatHeight <= window.innerHeight ? window.innerHeight - top - 12 : maxH;
    h = Math.round(Math.max(CFG.minChatHeight, Math.min(h, maxH)));
    const cur = parseInt(slot.style.getPropertyValue('--bp-chat-h'), 10) || 0;
    if (Math.abs(cur - h) > 2) slot.style.setProperty('--bp-chat-h', h + 'px');
  }

  function maybeAutoTheater(flexy) {
    if (!CFG.autoTheater || flexy.hasAttribute('theater')) return;
    const vid = new URLSearchParams(location.search).get('v');
    if (theaterDoneFor === vid) return;
    const btn = document.querySelector('.ytp-size-button');
    if (btn) { theaterDoneFor = vid; btn.click(); }
  }

  function tick() {
    const flexy = document.querySelector('ytd-watch-flexy');
    const on = !!(wantActive() && isWatch() && flexy && !flexy.hasAttribute('hidden'));
    html.classList.toggle('bp-yt', on);
    if (on !== lastOn) { lastOn = on; nudge(); }

    const chat = document.querySelector('ytd-live-chat-frame#chat');
    const hasChat = on && chat && !chat.hasAttribute('hidden');
    if (!hasChat) { undockChat(chat); return; }

    maybeAutoTheater(flexy);
    dockChat(flexy, chat);
    updateHeight();
  }

  setInterval(tick, CFG.tickMs);
  window.addEventListener('yt-navigate-finish', () => setTimeout(tick, 50));
  window.addEventListener('resize', () => requestAnimationFrame(updateHeight));
  mq.addEventListener('change', tick);
})();
