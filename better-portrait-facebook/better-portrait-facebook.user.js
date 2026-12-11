// ==UserScript==
// @name         Better Portrait - Facebook
// @namespace    better-portrait
// @version      0.3.0
// @author       S4ltF1sh
// @description  Portrait screens: stretch the Facebook feed to fill the empty space on the right. Collapsible left sidebar (icon rail) in any orientation. Media viewer: comments hidden by default, TikTok-style toggle that opens them in a floating card (or a bottom sheet that rescales the media).
// @match        https://www.facebook.com/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(() => {
  'use strict';

  // ===================== CONFIG =====================
  const CFG = {
    onlyPortrait: true,           // widen the feed only in portrait (it is also widened whenever the sidebar is a rail). false = always
    maxFeedWidth: 0,              // portrait: max feed width in px; 0 = fill all available space
    maxFeedWidthLandscape: 1100,  // landscape: max feed width in px; 0 = fill (very wide images otherwise)
    hideRightRail: true,          // hide the right rail (contacts/sponsored) on the home page in portrait
    railWidth: 64,                // width of the collapsed left sidebar (px)
    railHotkey: 'r',              // Alt + this key toggles the rail; '' = disabled

    // Media viewer (opening a photo / video full screen)
    viewerCommentsOpen: false,    // show the comments panel when a viewer opens
    viewerLayout: 'float',        // 'float' = floating card over the media (like YouTube Shorts);
                                  // 'auto' = bottom sheet in portrait, side panel in landscape; or 'bottom' / 'side'
    viewerFloatWidth: 0.8,        // floating card: width as a share of the screen width
    viewerFloatHeight: 0.65,      // floating card: default height as a share of the viewer (drag the handle to change)
    viewerSideWidth: 420,         // side panel width (px)
    viewerMinSheet: 0.35,         // bottom sheet takes at least this share of the height
    viewerMinMedia: 0.3,          // media keeps at least this share of the height
    viewerHotkey: 'c',            // Alt + this key toggles comments in the viewer; '' = disabled
    debug: false,
  };
  // ====================================================

  const STORE_RAIL = 'bp_fb_rail';
  const log = (...a) => CFG.debug && console.log('[bp-fb]', ...a);
  const mq = window.matchMedia('(orientation: portrait)');
  const html = document.documentElement;
  let railOn = GM_getValue(STORE_RAIL, false);

  // Facebook uses obfuscated class names (x1abc...), so we rely only on roles + measured sizes,
  // then tag elements with data-attributes for the CSS below to override. Every rule is gated by a class on <html>.
  GM_addStyle(`
    html { --bp-rail-w: ${CFG.railWidth}px; }

    /* --- Wide feed --- */
    html.bp-fb [data-bp-fb="fill"] {
      width: auto !important;
      max-width: none !important;
      min-width: 0 !important;
      align-self: stretch !important;
      box-sizing: border-box !important;
    }
    html.bp-fb [data-bp-fb="grow"] {
      flex: 1 1 auto !important;
      max-width: none !important;
      min-width: 0 !important;
    }
    html.bp-fb [data-bp-fb-limit] {
      max-width: var(--bp-feed-max, none) !important;
      margin-left: auto !important;
      margin-right: auto !important;
      padding-left: 16px !important;
      padding-right: 16px !important;
    }
    html.bp-fb.bp-fb-home [role="complementary"] { display: none !important; }

    /* --- Left sidebar collapsed to an icon rail --- */
    html.bp-fb-rail [data-bp-fb-rail] {
      width: var(--bp-rail-w) !important;
      min-width: var(--bp-rail-w) !important;
      max-width: var(--bp-rail-w) !important;
      flex: 0 0 var(--bp-rail-w) !important;
      overflow-x: hidden !important;
    }
    /* Hide labels but keep icons (elements that contain an icon keep their color for currentColor SVGs) */
    html.bp-fb-rail [data-bp-fb-rail-root] :is(span, a, h2, h3, h4, div):not(:has(svg, img, i)) {
      color: transparent !important;
    }
    /* Layouts where the sidebar is position:fixed and the content is pushed by a big left offset */
    html.bp-fb-rail [data-bp-fb-offset="margin"] { margin-left: var(--bp-rail-w) !important; }
    html.bp-fb-rail [data-bp-fb-offset="padding"] { padding-left: var(--bp-rail-w) !important; }

    /* --- Toggle button --- */
    #bp-fb-rail-btn {
      position: fixed; left: calc(var(--bp-rail-w) / 2 - 18px); bottom: 120px; z-index: 300;
      display: none; width: 36px; height: 36px; padding: 0;
      border: 0; border-radius: 50%; cursor: pointer;
      background: var(--secondary-button-background, #3a3b3c);
      color: var(--primary-text, #e4e6eb);
      font: 600 18px/36px system-ui, sans-serif;
      box-shadow: 0 2px 8px rgba(0, 0, 0, .3);
    }
    #bp-fb-rail-btn:hover { background: var(--secondary-button-background-floating, #4e4f50); }
    html.bp-fb-hasnav #bp-fb-rail-btn { display: block; }
    html.bp-fbv #bp-fb-rail-btn { display: none !important; }

    /* --- Media viewer: [media][comments] row --- */
    html.bp-fbv [data-bp-fbv="row"] {
      display: flex !important; flex-direction: row !important;
      height: var(--bp-fbv-h, 100vh) !important; max-height: none !important;
      overflow: hidden !important;
    }
    html.bp-fbv.bp-fbv-col [data-bp-fbv="row"] { flex-direction: column !important; }

    /* Media column always takes the remaining space */
    html.bp-fbv [data-bp-fbv="media"] {
      flex: 1 1 0% !important;
      min-width: 0 !important; min-height: 0 !important;
      max-width: none !important; max-height: none !important;
      width: auto !important; height: auto !important;
      overflow: hidden !important;
    }
    /* Wrappers between the media column and the <img>/<video>: fill and center */
    html.bp-fbv [data-bp-fbv-mpath] {
      width: 100% !important; height: 100% !important;
      max-width: none !important; max-height: none !important; min-height: 0 !important;
    }
    html.bp-fbv [data-bp-fbv-mcenter] {
      display: flex !important; align-items: center !important; justify-content: center !important;
    }
    /* Media itself: contain inside the media column (sizes in px, updated on every frame of the animation) */
    html.bp-fbv img[data-bp-fbv-el] {
      width: auto !important; height: auto !important;
      max-width: var(--bp-fbv-mw, 100%) !important; max-height: var(--bp-fbv-mh, 100%) !important;
      object-fit: contain !important;
    }
    html.bp-fbv video[data-bp-fbv-el] {
      width: 100% !important; height: 100% !important;
      max-width: var(--bp-fbv-mw, 100%) !important; max-height: var(--bp-fbv-mh, 100%) !important;
      object-fit: contain !important;
    }

    /* Loading skeleton shown while a viewer opens (includes a placeholder comments column): hide it */
    html.bp-fbv-loading :is([data-visualcompletion="loading-state"], [data-bp-fbv-skel]) { visibility: hidden !important; }

    /* Comments column */
    html.bp-fbv [data-bp-fbv="panel"] {
      min-width: 0 !important; min-height: 0 !important;
      max-width: none !important; max-height: none !important;
      overflow: hidden !important;
    }
    html.bp-fbv.bp-fbv-anim [data-bp-fbv="panel"] { transition: flex-basis .32s cubic-bezier(.2, .8, .2, 1) !important; }
    html.bp-fbv:not(.bp-fbv-open):not(.bp-fbv-float) [data-bp-fbv="panel"] { flex: 0 0 0px !important; padding: 0 !important; border: 0 !important; }

    /* Floating card over the media (like YouTube Shorts): out of the layout, so the media never rescales */
    html.bp-fbv.bp-fbv-float [data-bp-fbv="panel"] {
      position: fixed !important; z-index: 399 !important;
      left: 50% !important; right: auto !important; top: auto !important; bottom: 16px !important;
      width: var(--bp-fbv-fw, 80vw) !important;
      height: var(--bp-fbv-sheet, 65vh) !important;
      flex: none !important; margin: 0 !important;
      border-radius: 16px !important; overflow-x: hidden !important; overflow-y: auto !important;
      background: var(--surface-background, #242526) !important;
      box-shadow: 0 8px 32px rgba(0, 0, 0, .5) !important;
      transform: translateX(-50%) !important; opacity: 1;
    }
    /* Fade/slide only on user toggles: when a viewer opens, the panel must vanish instantly */
    html.bp-fbv.bp-fbv-float.bp-fbv-anim [data-bp-fbv="panel"] {
      transition: opacity .2s, transform .25s cubic-bezier(.2, .8, .2, 1), visibility .25s !important;
    }
    html.bp-fbv.bp-fbv-float [data-bp-fbv-unscroll] {
      height: auto !important; max-height: none !important; min-height: 0 !important;
      overflow: visible !important;
    }
    html.bp-fbv.bp-fbv-float:not(.bp-fbv-open) [data-bp-fbv="panel"] {
      opacity: 0 !important; visibility: hidden !important; pointer-events: none !important;
      transform: translate(-50%, 32px) !important;
    }
    html.bp-fbv.bp-fbv-open:not(.bp-fbv-bottom):not(.bp-fbv-float) [data-bp-fbv="panel"] {
      flex: 0 0 var(--bp-fbv-side, 420px) !important; width: var(--bp-fbv-side, 420px) !important;
    }
    html.bp-fbv.bp-fbv-bottom [data-bp-fbv="panel"] { width: 100% !important; height: auto !important; }
    html.bp-fbv.bp-fbv-bottom.bp-fbv-open [data-bp-fbv="panel"] {
      flex: 0 0 var(--bp-fbv-sheet, 55%) !important;
      border-radius: 16px 16px 0 0 !important;
      box-shadow: 0 -8px 24px rgba(0, 0, 0, .35) !important;
    }
    /* Inner blocks that were as wide as the column / sized from the viewport height */
    html.bp-fbv [data-bp-fbv-wfill] { width: 100% !important; max-width: none !important; min-width: 0 !important; }
    html.bp-fbv.bp-fbv-bottom [data-bp-fbv-hfill] {
      height: calc(var(--bp-fbv-sheet, 55vh) - var(--bp-fbv-d, 0px)) !important;
      max-height: none !important; min-height: 0 !important;
    }

    /* TikTok-style comment button */
    #bp-fbv-btn {
      position: fixed; z-index: 400; display: none;
      flex-direction: column; align-items: center; gap: 6px;
      padding: 0; border: 0; outline: none; background: none; cursor: pointer;
      color: #fff; font: 700 12px/1.2 system-ui, sans-serif;
      text-shadow: 0 0 3px rgba(0, 0, 0, .9), 0 1px 2px rgba(0, 0, 0, .9);
    }
    html.bp-fbv #bp-fbv-btn { display: flex; }
    #bp-fbv-btn .bp-circle {
      display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%;
      background: rgba(22, 24, 35, .55); backdrop-filter: blur(8px);
      box-shadow: 0 2px 8px rgba(0, 0, 0, .35);
      transition: background .15s, transform .15s;
    }
    #bp-fbv-btn:hover .bp-circle { background: rgba(22, 24, 35, .75); }
    #bp-fbv-btn:active .bp-circle { transform: scale(.92); }
    #bp-fbv-btn:focus-visible .bp-circle { box-shadow: 0 0 0 2px #fff; }
    #bp-fbv-btn svg { width: 26px; height: 26px; fill: currentColor; }

    /* The sheet scrolls as a whole when Facebook's own content has no inner scroll area */
    html.bp-fbv.bp-fbv-bottom.bp-fbv-open [data-bp-fbv="panel"] { overflow-y: auto !important; }

    /* Drag handle on top of the bottom sheet */
    #bp-fbv-grip {
      position: fixed; z-index: 401; display: none; height: 20px;
      cursor: ns-resize; touch-action: none;
    }
    html.bp-fbv:is(.bp-fbv-bottom, .bp-fbv-float).bp-fbv-open #bp-fbv-grip { display: grid; place-items: center; }    #bp-fbv-grip span {
      width: 44px; height: 5px; border-radius: 3px;
      background: rgba(255, 255, 255, .45); box-shadow: 0 0 3px rgba(0, 0, 0, .6);
      transition: background .15s, width .15s;
    }
    #bp-fbv-grip:hover span, html.bp-fbv-dragging #bp-fbv-grip span { background: rgba(255, 255, 255, .85); width: 64px; }
    html.bp-fbv-dragging, html.bp-fbv-dragging * { cursor: ns-resize !important; user-select: none !important; }
  `);

  const isPortrait = () => mq.matches;
  const isHome = () => location.pathname === '/' || location.pathname === '/home.php';
  const px = (v) => (v && v.endsWith('px') ? parseFloat(v) : NaN);

  function isFlexRow(el) {
    const cs = getComputedStyle(el);
    return (cs.display === 'flex' || cs.display === 'inline-flex') && !cs.flexDirection.startsWith('column');
  }

  function mark(el, kind) {
    if (el.getAttribute('data-bp-fb') !== kind) el.setAttribute('data-bp-fb', kind);
  }

  // Mark an element so it fills its parent's width
  function widen(el) {
    const parent = el.parentElement;
    if (!parent) return;
    mark(el, isFlexRow(parent) ? 'grow' : 'fill');
  }

  // Width-constrained sibling blocks (the "What's on your mind" composer, stories, ...)
  function widenSiblings(pathEl, parentWidth) {
    for (const child of pathEl.children) {
      if (child.hasAttribute('data-bp-fb')) continue;
      const cs = getComputedStyle(child);
      if (cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed') continue;
      const w = child.getBoundingClientRect().width;
      if (w < 200) continue;
      const mw = px(cs.maxWidth);
      if ((!isNaN(mw) && mw < parentWidth - 8) || w < parentWidth - 40) widen(child);
    }
  }

  // Individual posts may contain fixed max-widths (~500-700px)
  const scannedPosts = new WeakSet();
  function widenPosts(feed) {
    for (const post of feed.children) {
      if (scannedPosts.has(post)) continue;
      scannedPosts.add(post);
      let level = [post];
      for (let depth = 0; depth < 4 && level.length; depth++) {
        const next = [];
        for (const el of level) {
          const mw = px(getComputedStyle(el).maxWidth);
          if (!isNaN(mw) && mw >= 400 && mw <= 800) widen(el);
          if (el.children.length <= 6) next.push(...el.children);
        }
        level = next;
      }
    }
  }

  // ---------- Left sidebar rail ----------

  let leftNav = null;

  function findLeftNav() {
    if (leftNav?.isConnected) return leftNav;
    leftNav = null;
    for (const nav of document.querySelectorAll('[role="navigation"]')) {
      if (nav.closest('[role="banner"], [role="main"]')) continue;
      const r = nav.getBoundingClientRect();
      if (r.left < 100 && r.height > 200 && r.width >= 150 && r.width <= 500) { leftNav = nav; break; }
    }
    return leftNav;
  }

  // Mark the sidebar column: from the nav up to the child of the row that also holds [role="main"]
  function markRail(nav) {
    if (nav.hasAttribute('data-bp-fb-rail')) return true;
    const main = document.querySelector('[role="main"]');
    const vw = document.documentElement.clientWidth;
    const path = [];
    for (let el = nav; el && el !== document.body && path.length < 20; el = el.parentElement) {
      if (el.getBoundingClientRect().width > 500) return false; // safety: not a sidebar column anymore
      path.push(el);
      const parent = el.parentElement;
      if (!parent || (main && parent.contains(main)) || parent.getBoundingClientRect().width >= vw * 0.95) break;
    }
    if (!path.length) return false;
    for (const el of path) el.setAttribute('data-bp-fb-rail', '');
    path[path.length - 1].setAttribute('data-bp-fb-rail-root', '');
    log('rail path', path);
    return true;
  }

  let railBtn = null;

  function ensureButton() {
    if (railBtn?.isConnected) return;
    railBtn = document.createElement('button');
    railBtn.id = 'bp-fb-rail-btn';
    railBtn.type = 'button';
    railBtn.addEventListener('click', toggleRail);
    document.body.append(railBtn);
  }

  function renderButton() {
    if (!railBtn) return;
    const hk = CFG.railHotkey ? ` (Alt+${CFG.railHotkey.toUpperCase()})` : '';
    railBtn.textContent = railOn ? '»' : '«';
    railBtn.title = (railOn ? 'Expand sidebar' : 'Collapse sidebar') + hk;
  }

  function toggleRail() {
    railOn = !railOn;
    GM_setValue(STORE_RAIL, railOn);
    apply();
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  // ---------- Media viewer ----------

  // Material Icons (Google, Apache 2.0) paths, 24x24 viewBox
  const ICON = {
    comment: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  };
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let viewer = null;        // { row, panel, media }
  let inViewer = false;
  let viewerOpen = CFG.viewerCommentsOpen;
  let viewerBtn = null, viewerBtnLabel = null, viewerBtnPath = null;

  function isViewerUrl() {
    const p = location.pathname;
    return /^\/photo(\.php|\/)?$/.test(p)
      || /\/(photos|videos)\//.test(p)
      || (/^\/watch\/?$/.test(p) && new URLSearchParams(location.search).has('v'));
  }

  const isConnected = (v) => v && v.row.isConnected && v.panel.isConnected && v.media.isConnected;

  // The sibling of `col` (inside `row`) that holds the big photo/video, if any
  function mediaSibling(row, col) {
    let media = null, best = 0;
    for (const child of row.children) {
      if (child === col) continue;
      const r = child.getBoundingClientRect();
      const area = r.width * r.height;
      if (area <= best || r.width < 200 || r.height < 200) continue;
      const big = [...child.querySelectorAll('img, video')].some((m) => {
        const mr = m.getBoundingClientRect();
        return mr.width >= 200 && mr.height >= 150;
      });
      if (big) { best = area; media = child; }
    }
    return media;
  }

  // Find the viewer: the comments live in [role=complementary] and the photo/video in a sibling
  // branch. Facebook shows them side by side on wide windows and stacked on narrow ones.
  function findViewer() {
    if (!isViewerUrl()) return null;
    if (isConnected(viewer)) return viewer;
    viewer = null;
    const vw = window.innerWidth, vh = window.innerHeight;

    const candidates = [...document.querySelectorAll('[role="complementary"]')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width >= 250 && r.height >= 150;
    });
    // Prefer the one inside the viewer dialog over a right rail still rendered under it
    const start = candidates.find((el) => el.closest('[role="dialog"]')) || candidates[candidates.length - 1];
    if (!start) return null;

    // Climb until the parent also holds the media branch
    let col = start, row = null, media = null;
    for (let i = 0; i < 15 && col.parentElement && col.parentElement !== document.body; i++) {
      media = mediaSibling(col.parentElement, col);
      if (media) { row = col.parentElement; break; }
      col = col.parentElement;
    }
    if (!row) return null;

    const pr = col.getBoundingClientRect();
    row.setAttribute('data-bp-fbv', 'row');
    col.setAttribute('data-bp-fbv', 'panel');
    media.setAttribute('data-bp-fbv', 'media');
    const rowTop = Math.max(0, row.getBoundingClientRect().top);
    html.style.setProperty('--bp-fbv-h', Math.round(window.innerHeight - rowTop) + 'px');
    // Side-by-side layout: the panel's inner blocks are sized from the viewport height
    const side = pr.height >= vh * 0.8 && pr.width < vw * 0.6;
    const stacked = pr.top >= media.getBoundingClientRect().bottom - 1; // Facebook put the comments under the media
    viewer = { row, panel: col, media, w0: pr.width, h0: pr.height, side, stacked, el: null };
    markPanel(viewer); // measure now, while Facebook still shows the panel at its own size
    log('viewer', viewer);
    return viewer;
  }

  // Loading skeleton: a tall column on the right half of the screen, before the real viewer exists.
  // Mark the outermost such block (geometry only, because the skeleton has no useful roles).
  function markSkeleton() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const isCol = (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= vw * 0.45 && r.width >= 250 && r.width <= vw * 0.55 && r.height >= vh * 0.6;
    };
    for (const el of document.body.querySelectorAll('div')) {
      if (el.hasAttribute('data-bp-fbv-skel') || !isCol(el)) continue;
      if (el.parentElement && isCol(el.parentElement)) continue; // not the outermost
      el.setAttribute('data-bp-fbv-skel', '');
    }
  }

  // Mark the comment column's inner blocks: full-width ones get width:100%, and viewport-tall ones
  // (outside scroll areas) get a height relative to the sheet. Re-run while open, because Facebook
  // renders comments lazily.
  function markPanel(v) {
    const minW = Math.min(v.w0, v.panel.getBoundingClientRect().width || v.w0) - 48;
    if (minW < 150) return; // panel is collapsed or mid-animation: nothing reliable to measure
    let count = 0;
    const walk = (el, depth, inScroll) => {
      for (const ch of el.children) {
        if (count > 500) return;
        const r = ch.getBoundingClientRect();
        if (r.width < minW) continue; // narrower block = inner content, leave it alone
        const cs = getComputedStyle(ch);
        if (cs.position === 'absolute' || cs.position === 'fixed') continue;
        if (!ch.hasAttribute('data-bp-fbv-wfill')) { ch.setAttribute('data-bp-fbv-wfill', ''); count++; }
        if (v.side && !inScroll && !ch.hasAttribute('data-bp-fbv-hfill') && r.height >= v.h0 * 0.5 && r.height <= v.h0 + 1) {
          ch.setAttribute('data-bp-fbv-hfill', '');
          ch.style.setProperty('--bp-fbv-d', Math.max(0, Math.round(v.h0 - r.height)) + 'px');
        }
        if (depth < 30) walk(ch, depth + 1, inScroll || /(auto|scroll)/.test(cs.overflowY));
      }
    };
    walk(v.panel, 0, false);
  }

  // Floating card: Facebook sizes its own comment scroller (and the blocks around it) from the
  // original layout, so its height changes with the number of comments and leaves gaps or clips.
  // Flatten those scrollers so the content flows naturally and the card itself is the only scroll area.
  // Facebook toggles overflow on hover, so detect by content that doesn't fit rather than by style.
  function unscroll(v) {
    for (const el of v.panel.querySelectorAll('*')) {
      if (el.clientHeight < 200 || el.scrollHeight <= el.clientHeight + 4) continue; // small widgets keep their scroll
      if (el.hasAttribute('data-bp-fbv-unscroll')) continue;
      if (getComputedStyle(el).overflowY === 'visible') continue;
      for (let p = el; p && p !== v.panel; p = p.parentElement) {
        if (p.hasAttribute('data-bp-fbv-unscroll')) break;
        p.setAttribute('data-bp-fbv-unscroll', '');
      }
    }
  }

  // Mark the main <img>/<video> and the wrappers above it (they change when you go to the next photo)
  function markMedia(v) {
    const el = biggestMedia(v.media);
    if (!el || el === v.el) return;
    v.media.querySelectorAll('[data-bp-fbv-el], [data-bp-fbv-mpath], [data-bp-fbv-mcenter]').forEach((e) => {
      e.removeAttribute('data-bp-fbv-el');
      e.removeAttribute('data-bp-fbv-mpath');
      e.removeAttribute('data-bp-fbv-mcenter');
    });
    el.setAttribute('data-bp-fbv-el', '');
    for (let p = el.parentElement; p && p !== v.media; p = p.parentElement) {
      const pos = getComputedStyle(p).position;
      if (pos === 'absolute' || pos === 'fixed') continue; // positioned layers already span their box
      p.setAttribute('data-bp-fbv-mpath', '');
    }
    if (el.parentElement && el.parentElement !== v.media && el.parentElement.children.length === 1) {
      el.parentElement.setAttribute('data-bp-fbv-mcenter', '');
    }
    v.el = el;
  }

  // Media max size in px = media column size, so it always fits (contain) while the column animates
  function sizeMedia(v) {
    const r = v.media.getBoundingClientRect();
    html.style.setProperty('--bp-fbv-mw', Math.round(r.width) + 'px');
    html.style.setProperty('--bp-fbv-mh', Math.round(r.height) + 'px');
  }

  function biggestMedia(container) {
    let best = null, bestArea = 0;
    for (const el of container.querySelectorAll('img, video')) {
      const r = el.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) { bestArea = area; best = el; }
    }
    return best;
  }

  // Bottom sheet height, as a share of the viewer height. Chosen once per viewer session
  // (so it doesn't jump when you go to the next photo): the height you dragged it to last time,
  // or, if you never did, whatever the first media needs at full width (like TikTok).
  // Floating mode keeps its own height (a plain share of the viewer, no media maths needed).
  const STORE_SHEET = 'bp_fb_sheet';
  const STORE_FLOAT = 'bp_fb_float';
  const isFloat = () => CFG.viewerLayout === 'float';
  const sheetStore = () => (isFloat() ? STORE_FLOAT : STORE_SHEET);
  let sheetFrac = null;

  function autoSheetFrac(v, r) {
    const m = v.el || biggestMedia(v.media);
    let aspect = 16 / 9;
    if (m?.tagName === 'VIDEO' && m.videoWidth) aspect = m.videoWidth / m.videoHeight;
    else if (m?.naturalWidth) aspect = m.naturalWidth / m.naturalHeight;
    else if (m) { const mr = m.getBoundingClientRect(); if (mr.height) aspect = mr.width / mr.height; }
    let mediaH = r.width / aspect;
    mediaH = Math.min(Math.max(mediaH, r.height * CFG.viewerMinMedia), r.height * (1 - CFG.viewerMinSheet));
    return 1 - mediaH / r.height;
  }

  function applySheet(v) {
    const r = v.row.getBoundingClientRect();
    if (!r.height) return;
    if (sheetFrac == null) {
      sheetFrac = GM_getValue(sheetStore(), null) ?? (isFloat() ? CFG.viewerFloatHeight : autoSheetFrac(v, r));
    }
    html.style.setProperty('--bp-fbv-sheet', Math.round(r.height * sheetFrac) + 'px');
  }

  // ---- Drag handle on top of the sheet ----
  let grip = null, dragging = false;

  function ensureGrip() {
    if (grip?.isConnected) return;
    grip = document.createElement('div');
    grip.id = 'bp-fbv-grip';
    grip.title = 'Drag to resize comments · double-click to reset';
    grip.append(document.createElement('span'));
    grip.addEventListener('pointerdown', (e) => {
      if (!viewer || e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      grip.setPointerCapture(e.pointerId);
      html.classList.add('bp-fbv-dragging');
    });
    grip.addEventListener('pointermove', (e) => {
      if (!dragging || !viewer) return;
      const r = viewer.row.getBoundingClientRect();
      const bottom = isFloat() ? window.innerHeight - 16 : r.bottom; // the card floats 16px above the bottom
      sheetFrac = Math.min(isFloat() ? 0.95 : 0.85, Math.max(0.15, (bottom - e.clientY) / r.height));
      html.style.setProperty('--bp-fbv-sheet', Math.round(r.height * sheetFrac) + 'px');
      sizeMedia(viewer);
      placeViewerButton();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      html.classList.remove('bp-fbv-dragging');
      GM_setValue(sheetStore(), sheetFrac);
      window.dispatchEvent(new Event('resize')); // let Facebook re-measure a video player once
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => {
      if (!viewer) return;
      GM_setValue(sheetStore(), null);
      sheetFrac = null;
      html.classList.add('bp-fbv-anim');
      updateViewer();
      followTransition();
    });
    document.body.append(grip);
  }

  function svgIcon(d) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }

  function ensureViewerButton() {
    if (viewerBtn?.isConnected) return;
    viewerBtn = document.createElement('button');
    viewerBtn.id = 'bp-fbv-btn';
    viewerBtn.type = 'button';
    const circle = document.createElement('span');
    circle.className = 'bp-circle';
    const svg = svgIcon(ICON.comment);
    viewerBtnPath = svg.firstChild;
    circle.append(svg);
    viewerBtnLabel = document.createElement('span');
    viewerBtn.append(circle, viewerBtnLabel);
    viewerBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleViewerComments(); });
    document.body.append(viewerBtn);
  }

  function renderViewerButton() {
    const hk = CFG.viewerHotkey ? ` (Alt+${CFG.viewerHotkey.toUpperCase()})` : '';
    viewerBtnLabel.textContent = viewerOpen ? 'Hide' : 'Comments';
    viewerBtnPath.setAttribute('d', viewerOpen ? ICON.close : ICON.comment);
    viewerBtn.title = (viewerOpen ? 'Hide comments' : 'Show comments') + hk;
  }

  // Comment button: right edge of the media area, above the video controls and below the next arrow.
  // Grip: on the top edge of the sheet. Both follow the layout while it animates or is dragged.
  function placeViewerButton() {
    if (!viewer) return;
    const r = viewer.media.getBoundingClientRect();
    if (viewerBtn) {
      const top = Math.max(r.top + r.height / 2 + 60, r.bottom - 100 - 70);
      viewerBtn.style.left = Math.round(r.right - 20 - 48) + 'px';
      viewerBtn.style.top = Math.round(top) + 'px';
    }
    if (grip) {
      const pr = viewer.panel.getBoundingClientRect();
      grip.style.left = Math.round(pr.left) + 'px';
      grip.style.width = Math.round(pr.width) + 'px';
      grip.style.top = Math.round(pr.top - 10) + 'px';
    }
  }

  function updateViewer() {
    const v = findViewer();
    html.classList.toggle('bp-fbv', !!v);
    // Viewer URL but the viewer isn't rendered yet: Facebook shows a loading skeleton (with a comments column)
    html.classList.toggle('bp-fbv-loading', !v && isViewerUrl());
    if (!v && isViewerUrl()) markSkeleton();
    if (!v) {
      if (inViewer) { // next viewer starts from the defaults
        inViewer = false;
        viewerOpen = CFG.viewerCommentsOpen;
        sheetFrac = null;
      }
      return;
    }
    inViewer = true;
    const float = isFloat();
    const bottom = CFG.viewerLayout === 'bottom' || (CFG.viewerLayout === 'auto' && isPortrait());
    html.classList.toggle('bp-fbv-float', float);
    html.classList.toggle('bp-fbv-bottom', bottom);
    // Float keeps Facebook's own direction (stacked on narrow windows, side by side on wide ones)
    html.classList.toggle('bp-fbv-col', bottom || (float && v.stacked));
    html.classList.toggle('bp-fbv-open', viewerOpen);
    html.style.setProperty('--bp-fbv-side', CFG.viewerSideWidth + 'px');
    html.style.setProperty('--bp-fbv-fw', Math.round(CFG.viewerFloatWidth * 100) + 'vw');
    markMedia(v);
    if ((bottom || float) && viewerOpen && !dragging) applySheet(v);
    sizeMedia(v);
    const animating = html.classList.contains('bp-fbv-anim');
    if (viewerOpen && !animating) { markPanel(v); if (float) unscroll(v); }
    ensureGrip();
    ensureViewerButton();
    renderViewerButton();
    placeViewerButton();
  }

  // Follow the panel animation frame by frame: resize the media, move the button,
  // and let Facebook re-measure its video player
  function followTransition(ms = 380) {
    const end = performance.now() + ms;
    const step = () => {
      if (viewer) { sizeMedia(viewer); placeViewerButton(); }
      window.dispatchEvent(new Event('resize'));
      if (performance.now() < end) { requestAnimationFrame(step); return; }
      html.classList.remove('bp-fbv-anim');
      if (viewer && viewerOpen) { markPanel(viewer); if (isFloat()) unscroll(viewer); sizeMedia(viewer); placeViewerButton(); }
    };
    requestAnimationFrame(step);
  }

  function toggleViewerComments() {
    if (!viewer) return;
    viewerOpen = !viewerOpen;
    html.classList.add('bp-fbv-anim'); // animate only on user toggles, never when the viewer first opens
    updateViewer();
    followTransition();
  }

  // ---------- Main ----------

  function apply() {
    updateViewer();
    const nav = findLeftNav();
    const hasRail = !!(nav && markRail(nav));
    html.classList.toggle('bp-fb-hasnav', hasRail);
    html.classList.toggle('bp-fb-rail', hasRail && railOn);
    if (hasRail) { ensureButton(); renderButton(); }

    const portrait = isPortrait();
    const on = !CFG.onlyPortrait || portrait || (hasRail && railOn);
    html.classList.toggle('bp-fb', on);
    html.classList.toggle('bp-fb-home', on && portrait && CFG.hideRightRail && isHome());
    if (!on) return;

    const max = portrait ? CFG.maxFeedWidth : CFG.maxFeedWidthLandscape;
    html.style.setProperty('--bp-feed-max', max > 0 ? max + 'px' : 'none');

    const feed = document.querySelector('[role="main"] [role="feed"]') || document.querySelector('[role="feed"]');
    if (!feed) return;

    const vw = document.documentElement.clientWidth;
    // Walk up from the feed until the container shared with the left nav / a full-width container
    const path = [];
    for (let el = feed; el && el !== document.body; el = el.parentElement) {
      if (el !== feed && (el.querySelector('[role="navigation"]') || el.getBoundingClientRect().width >= vw * 0.95)) break;
      path.push(el);
    }
    if (!path.length) return;

    for (const el of path) widen(el);

    const top = path[path.length - 1];
    document.querySelectorAll('[data-bp-fb-limit]').forEach((e) => e !== top && e.removeAttribute('data-bp-fb-limit'));
    top.setAttribute('data-bp-fb-limit', '');

    for (const el of path) {
      if (el === feed) continue;
      widenSiblings(el, el.getBoundingClientRect().width);
    }
    widenPosts(feed);

    // Content pushed right by a large left offset reserved for a fixed sidebar -> shrink it to the rail width
    if (hasRail && railOn) {
      for (const el of path) {
        if (el.hasAttribute('data-bp-fb-offset')) continue;
        const cs = getComputedStyle(el);
        if (px(cs.marginLeft) >= 200) el.setAttribute('data-bp-fb-offset', 'margin');
        else if (px(cs.paddingLeft) >= 200) el.setAttribute('data-bp-fb-offset', 'padding');
      }
    }
    log('feed path', path);
  }

  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; apply(); }, 400);
  };

  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (inViewer && CFG.viewerHotkey && key === CFG.viewerHotkey) {
      e.preventDefault();
      toggleViewerComments();
    } else if (!inViewer && CFG.railHotkey && key === CFG.railHotkey) {
      e.preventDefault();
      toggleRail();
    }
  }, true);

  // Viewer changes are handled synchronously in the observer callback (before the browser paints),
  // so Facebook's default layout never flashes. Everything else is throttled.
  new MutationObserver(() => {
    if (isViewerUrl() ? !isConnected(viewer) : inViewer) updateViewer();
    else if (viewer && viewerOpen && isFloat()) unscroll(viewer); // new comments / next photo: no flash of the old sizes
    schedule();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', schedule);
  mq.addEventListener('change', schedule);
  apply();
})();
