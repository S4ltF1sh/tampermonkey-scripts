// ==UserScript==
// @name         Better Portrait - Facebook
// @namespace    better-portrait
// @version      0.2.1
// @author       S4ltF1sh
// @description  Portrait screens: stretch the Facebook feed to fill the empty space on the right. Collapsible left sidebar (icon rail) in any orientation.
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

  // ---------- Main ----------

  function apply() {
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

  if (CFG.railHotkey) {
    window.addEventListener('keydown', (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === CFG.railHotkey) {
        e.preventDefault();
        toggleRail();
      }
    }, true);
  }

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', schedule);
  mq.addEventListener('change', schedule);
  apply();
})();
