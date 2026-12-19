// The script the built-in browser runs inside the Instagram page, in an
// isolated world (the page's own scripts can't see it). It turns what is on
// screen into numbered lines an AI can read without vision, and resolves a
// number back to the element when the AI wants to click it. Reading only:
// every click and keystroke is real input sent by the main process.
//
// Plain JS in a raw string: no backticks and no "${" in here.

const RAW = String.raw`
(() => {
  // A page left open across a hub update gets the new helpers (old numbered refs are dropped).
  if (window.__mk && window.__mk.v === '__MK_VERSION__') return;
  /** Discord's web app (its server icons are tree items, not links or buttons). */
  const DC = /^(www\.|canary\.|ptb\.)?discord\.com$/i.test(location.hostname);
  const INTER = 'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=textbox],[role=searchbox],[role=combobox],[role=menuitem],[role=menuitemradio],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=option],[contenteditable=""],[contenteditable=true]' + (DC ? ',[role=treeitem]' : '');
  const FIELDS = 'textarea,input[type=text],input[type=search],input:not([type]),[contenteditable=""],[contenteditable=true],[role=textbox]';
  const M = { n: 0, els: new Map(), ids: new WeakMap(), path: '', desc: new Map() };
  /** An element's number: the one it already has on this page, else the next free one. */
  const numOf = (el) => {
    let id = M.ids.get(el);
    if (!id) { id = ++M.n; M.ids.set(el, id); }
    M.els.set(id, el);
    if (!M.desc.has(id)) { try { M.desc.set(id, describe(el)); } catch (e) { /* found again only by number */ } }
    return id;
  };
  /** The post a control sits in, by its link (the same post re-drawn by the page has the same one). */
  function ctxOf(el) {
    const art = el.closest('article,[role=article]');
    if (!art) return '';
    const a = art.querySelector('a[href*="/status/"],a[href*="/p/"],a[href*="/reel/"],a[href*="/video/"],a[href*="/post/"],a[href*="/pin/"],a[href*="/shorts/"],a[href*="watch?v="]');
    return a ? (a.getAttribute('href') || '') : '';
  }
  /** What a numbered element is, kept so the same control can be found again after the page re-draws it. */
  function describe(el) {
    return { role: roleOf(el), name: nameOf(el), tag: el.tagName.toLowerCase(), href: el.getAttribute('href') || '', ctx: ctxOf(el), inDialog: !!el.closest('[role=dialog],dialog') };
  }
  /**
   * A numbered element the page threw away and drew again (a re-render, a feed that refreshed): the one control
   * now on the page with the same role, name, link and post takes over its number. Only when exactly one matches,
   * so a "Like" among many is never guessed at.
   */
  function refind(ref) {
    const d = M.desc.get(ref);
    if (!d || !(d.name || d.href)) return null;
    const hits = [];
    for (const el of deepAll(INTER)) {
      if (!el.isConnected || el.tagName.toLowerCase() !== d.tag || hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (roleOf(el) !== d.role || nameOf(el) !== d.name || (el.getAttribute('href') || '') !== d.href) continue;
      if (!!el.closest('[role=dialog],dialog') !== d.inDialog || ctxOf(el) !== d.ctx) continue;
      hits.push(el);
      if (hits.length > 1) return null;
    }
    if (hits.length !== 1) return null;
    M.els.set(ref, hits[0]);
    M.ids.set(hits[0], ref);
    return hits[0];
  }
  /** The element behind a number: the one listed, or the same control drawn again. */
  const elOf = (ref) => { const el = M.els.get(ref); return el && el.isConnected ? el : refind(ref); };
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const hidden = (el) => { const s = getComputedStyle(el); return s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse'; };
  const inView = (r, m) => r.width > 1 && r.height > 1 && r.bottom > -m && r.top < innerHeight + m && r.right > 0 && r.left < innerWidth;

  // Open shadow roots (web-component apps such as X Chat): look through them like the rest of the page.
  /** The innermost element at a point, through shadow roots. */
  const deepAt = (x, y) => { let t = document.elementFromPoint(x, y); while (t && t.shadowRoot) { const i = t.shadowRoot.elementFromPoint(x, y); if (!i || i === t) break; t = i; } return t; };
  /** a contains b, across shadow boundaries. */
  const within = (a, b) => { for (let n = b; n; n = n.parentNode || n.host) if (n === a) return true; return false; };
  /** Every element matching sel in the page and in its shadow roots. */
  function deepAll(sel, root) {
    const r = root || document;
    const out = [...r.querySelectorAll(sel)];
    for (const h of r.querySelectorAll('*')) if (h.shadowRoot) out.push(...deepAll(sel, h.shadowRoot));
    return out;
  }
  /** The focused element, inside shadow roots too. */
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  /** An element's rendered children: its shadow tree if it has one, a slot's assigned nodes, else its own children. */
  const kidsOf = (el) => {
    if (el.shadowRoot) return [...el.shadowRoot.childNodes];
    if (el.tagName === 'SLOT') { const a = el.assignedNodes({ flatten: true }); return a.length ? a : [...el.childNodes]; }
    return [...el.childNodes];
  };

  function roleOf(el) {
    const r = el.getAttribute('role');
    if (r) return r;
    const t = el.tagName.toLowerCase();
    if (t === 'a') return 'link';
    if (t === 'button' || t === 'summary') return 'button';
    if (t === 'textarea') return 'textbox';
    if (t === 'select') return 'combobox';
    if (t === 'input') {
      const ty = (el.type || 'text').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') return ty;
      if (ty === 'submit' || ty === 'button') return 'button';
      if (ty === 'file') return 'file';
      return 'textbox';
    }
    if (el.isContentEditable) return 'textbox';
    return t;
  }

  function nameOf(el) {
    const t = el.tagName.toLowerCase();
    let n = el.getAttribute('aria-label') || '';
    if (!n) {
      const ids = el.getAttribute('aria-labelledby');
      if (ids) n = ids.split(/\s+/).map((i) => { const x = document.getElementById(i); return x ? x.textContent : ''; }).join(' ');
    }
    if (!n && (t === 'input' || t === 'textarea')) {
      n = el.getAttribute('placeholder') || '';
      if (!n && el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) n = l.textContent; }
      if (!n) { const l = el.closest('label'); if (l) n = l.textContent; }
      if (!n && (el.type === 'submit' || el.type === 'button')) n = el.value;
      if (!n) n = el.getAttribute('name') || '';
    }
    // A tick box with no name of its own: the label that points at it, else the short line it sits in.
    if (!n && /^(checkbox|radio|switch)$/.test(roleOf(el))) {
      if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) n = l.textContent; }
      // (a switch often sits alone in its own box beside the words, so look a few boxes out for the first one with words)
      for (let p = el.parentElement, i = 0; !n && p && i < 5; p = p.parentElement, i++) { const line = clean(p.innerText); if (line) { if (line.length <= 240) n = line; break; } }
    }
    const field = t === 'input' || t === 'textarea' || t === 'select' || el.isContentEditable;
    if (!n && el.isContentEditable) n = el.getAttribute('aria-placeholder') || el.getAttribute('placeholder') || '';
    if (!n && !field) n = el.innerText;
    n = clean(n);
    // A button whose only text is a count (Threads' like / reply buttons show "3"): the icon inside says what it is
    // ("Like" or "Unlike"), so name it "Like 3".
    const countOnly = !field && /^[0-9][0-9.,]*\s*[KMB]?$/i.test(n) && !el.getAttribute('aria-label');
    if ((!n || countOnly) && !field) {
      const d = el.querySelector('[aria-label],img[alt],svg title');
      const label = d ? clean(d.getAttribute('aria-label') || d.getAttribute('alt') || d.textContent) : '';
      if (label) n = countOnly ? label + ' ' + n : label;
    }
    if (!n) n = clean(el.getAttribute('title'));
    return n;
  }

  // Tick boxes drawn by the page: the real checkbox or radio input is there for the keyboard and for screen readers
  // but is 1 px big, hidden, or lies under the box the page draws, and a click on the drawn box or on its label is
  // what ticks it.
  const TICK = 'input[type=checkbox],input[type=radio]';
  /** What stands on screen for such an input (the drawn box, else its label, else what it sits in); null for an
   *  input that shows itself, and for anything that is not a tick box. */
  function tickStand(el) {
    if (!el.matches || !el.matches(TICK)) return null;
    const r = el.getBoundingClientRect();
    if (!hidden(el) && r.width > 4 && r.height > 4 && getComputedStyle(el).pointerEvents !== 'none') {
      const off = r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth;
      const t = off ? null : deepAt(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      if (off || !t || within(el, t) || within(t, el)) return null;
    }
    const shown = (e) => { if (!e || e === el || hidden(e)) return false; const b = e.getBoundingClientRect(); return b.width > 6 && b.height > 6; };
    let label = el.closest('label');
    if (!shown(label)) label = el.labels ? [...el.labels].find(shown) || null : null;
    const small = (e) => { if (!shown(e) || e.matches(INTER) || e.querySelector(INTER)) return false; const b = e.getBoundingClientRect(); return b.width <= 56 && b.height <= 56; };
    const box = [el.nextElementSibling, el.previousElementSibling].find(small);
    if (box) return box;
    if (label) return label;
    const p = el.parentElement;
    return shown(p) && p.getBoundingClientRect().height <= 120 ? p : null;
  }
  /** A spot of a stand-in that ticks the box: on it, and not on a link or a button inside it. Null when none. */
  function tickSpot(el, sub) {
    const r = sub.getBoundingClientRect();
    const ys = [r.top + Math.min(r.height / 2, 14), r.top + r.height / 2];
    const xs = [r.left + Math.min(r.width / 2, 10), r.left + Math.min(r.width / 2, 18), r.left + r.width * 0.5, r.left + r.width * 0.25, r.left + r.width * 0.75, r.right - Math.min(r.width / 2, 10)];
    for (const y of ys) for (const x of xs) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const h = deepAt(x, y);
      if (!h || !(within(sub, h) || within(el, h))) continue;
      const c = h.closest ? h.closest('a[href],button,[role=button],[role=link],select,textarea') : null;
      if (c && within(sub, c) && c !== sub) continue;
      return [x, y];
    }
    return null;
  }

  const valueOf = (el) => { const t = el.tagName.toLowerCase(); return t === 'input' || t === 'textarea' || t === 'select' ? String(el.value || '') : clean(el.innerText); };

  function onTop(el, r) {
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const t = deepAt(x, y);
    if (!t || within(el, t) || within(t, el)) return true;
    // A suggestion list (hashtags, mentions, search) floats over the box being typed in and its layer catches the
    // hit test across the dialog: what is under it is still there and still clickable, so it is not hidden from the list.
    const lb = [...document.querySelectorAll('[role=listbox]')].find((l) => !within(l, el) && !hidden(l));
    if (!lb) return false;
    const layer = lb.closest('#layers > div') || lb;
    return within(layer, t) && !within(layer, el);
  }

  /** The handle Instagram shows as signed in (the "Profile" link in its own navigation). */
  function whoami() {
    for (const a of document.querySelectorAll('a[href^="/"]')) {
      const m = /^\/([A-Za-z0-9._]{1,30})\/$/.exec(a.getAttribute('href') || '');
      if (!m) continue;
      if (clean(a.innerText) === 'Profile') return m[1];
      const img = a.querySelector('img[alt]');
      if (img && img.alt.toLowerCase() === m[1].toLowerCase() + "'s profile picture") {
        const r = a.getBoundingClientRect();
        const nav = a.closest('nav,[role=navigation]');
        if (nav || r.left < 90 || r.top > innerHeight - 70) { if (!a.closest('article,main,[role=main],[role=dialog]')) return m[1]; }
      }
    }
    return null;
  }

  /** YouTube Studio: the channel it is working in (its id is in every Studio URL) and the name in its side bar. */
  function channel() {
    if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return null;
    const m = /\/channel\/(UC[A-Za-z0-9_-]{20,24})/.exec(location.pathname);
    let name = '';
    const n = document.querySelector('#entity-name,ytcp-navigation-drawer .entity-name,[id=entity-name]');
    if (n) name = clean(n.textContent);
    return { id: m && /^studio\./i.test(location.hostname) ? m[1] : '', name: cut(name, 80) };
  }

  const onX = () => /(^|\.)(x|twitter)\.com$/i.test(location.hostname);

  /** X: the handle signed in (its own Profile link in the side navigation). */
  function whoamiX() {
    const a = document.querySelector('a[data-testid=AppTabBar_Profile_Link]');
    const m = a && /^\/([A-Za-z0-9_]{1,15})$/.exec(a.getAttribute('href') || '');
    return m ? m[1] : null;
  }

  // X: the post a Reply button was pressed on. Its reply box opens as a dialog at /compose/post, where the post
  // being answered is shown without its link, so the box alone cannot say which conversation the reply goes into.
  // (Every reply sent from it used to be counted as one thread, "https://x.com/compose/post", and the per-thread
  // cap then refused them all.)
  const X_STATUS = /^(https:\/\/[^/]+\/[^/]+\/status\/\d+).*$/;
  function xStatusOf(art) {
    const t = art && art.querySelector('a[href*="/status/"] time');
    const link = t ? t.closest('a') : null;
    return link ? link.href.replace(X_STATUS, '$1') : '';
  }
  function xByOf(art) {
    const w = art && art.querySelector('[data-testid=User-Name] a[href^="/"]');
    const m = w && /^\/([A-Za-z0-9_]{1,15})$/.exec(w.getAttribute('href') || '');
    return m ? m[1] : '';
  }
  if (onX() && !window.__mkReplyWatch) {
    window.__mkReplyWatch = true;
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-testid=reply]') : null;
      const art = b ? b.closest('article') : null;
      const url = xStatusOf(art);
      if (!url) return;
      // On a post's own page the conversation is the post at the top; in a feed it is the post answered.
      let top = null;
      if (/^\/[A-Za-z0-9_]{1,15}\/status\/\d+/.test(location.pathname)) {
        const col = document.querySelector('[data-testid=primaryColumn]') || document;
        top = [...col.querySelectorAll('article')].find((a) => xStatusOf(a)) || null;
      }
      window.__mkReply = { url, who: xByOf(art), root: (top && xStatusOf(top)) || url, rootBy: top ? xByOf(top) : xByOf(art), at: Date.now() };
    }, true);
  }
  /** The post the open reply box answers (null when it is not a reply box, or the post is not known). */
  function xReplyTarget(el) {
    const r = window.__mkReply;
    const dlg = el.closest('[role=dialog]');
    if (!r || !dlg || Date.now() - r.at > 20 * 60000) return null;
    // The box names who it answers ("Replying to @name"): it has to be the post remembered.
    const said = clean(dlg.innerText || '').toLowerCase();
    if (!r.who || said.indexOf('@' + r.who.toLowerCase()) < 0) return null;
    return r;
  }

  /** X: the post an element belongs to, and who wrote it. */
  function postOfX(el) {
    const art = el.closest('article');
    let url = '';
    let creator = '';
    if (/^\/compose\/post/.test(location.pathname) || (el.closest('[role=dialog]') && !xStatusOf(art))) {
      const r = xReplyTarget(el);
      if (r) return { url: r.url, creator: '@' + r.who };
    }
    if (/^\/[A-Za-z0-9_]{1,15}\/status\/\d+/.test(location.pathname) && (!art || !art.closest('[role=dialog]'))) url = location.origin + location.pathname.replace(/^(\/[^/]+\/status\/\d+).*$/, '$1');
    if (art) {
      const t = art.querySelector('a[href*="/status/"] time');
      const link = t ? t.closest('a') : null;
      if (link) url = link.href.replace(/^(https:\/\/[^/]+\/[^/]+\/status\/\d+).*$/, '$1');
      const who = art.querySelector('[data-testid=User-Name] a[href^="/"]');
      const m = who && /^\/([A-Za-z0-9_]{1,15})$/.exec(who.getAttribute('href') || '');
      if (m) creator = '@' + m[1];
    } else {
      const m = /^\/([A-Za-z0-9_]{1,15})(\/|$)/.exec(location.pathname);
      if (m && !/^(home|explore|search|notifications|messages|settings|i|compose)$/i.test(m[1])) creator = '@' + m[1];
    }
    return { url: url || location.href, creator };
  }

  const onTt = () => /(^|\.)tiktok\.com$/i.test(location.hostname);

  /** TikTok: the handle signed in (its own Profile link in the side navigation). */
  function whoamiTt() {
    let a = document.querySelector('a[data-e2e=nav-profile]');
    if (!a) a = [...document.querySelectorAll('a[href^="/@"]')].find((x) => /^profile$/i.test(nameOf(x))) || null;
    const m = a && /^\/@([A-Za-z0-9._]{2,24})\/?$/.exec((a.getAttribute('href') || '').split('?')[0]);
    return m ? m[1] : null;
  }

  /** TikTok: the video an element belongs to, and who made it. */
  function postOfTt(el) {
    let url = '';
    let creator = '';
    const vm = /^\/@([A-Za-z0-9._]+)\/(video|photo)\/\d+/.exec(location.pathname);
    const box = el.closest('article,[data-e2e=recommend-list-item-container],[data-e2e=search_top-item],[data-e2e=user-post-item]');
    if (box) {
      const v = box.querySelector('a[href*="/video/"],a[href*="/photo/"]');
      if (v) url = v.href.split('?')[0];
      const who = box.querySelector('[data-e2e=video-author-uniqueid]');
      if (who && clean(who.textContent)) creator = '@' + clean(who.textContent).replace(/^@/, '');
      else {
        const l = box.querySelector('a[href^="/@"]');
        const m = l && /^\/@([A-Za-z0-9._]+)/.exec(l.getAttribute('href') || '');
        if (m) creator = '@' + m[1];
      }
    }
    if (!url && vm) url = location.origin + location.pathname.replace(/^(\/@[^/]+\/(video|photo)\/\d+).*$/, '$1');
    if (!creator && vm) creator = '@' + vm[1];
    if (!creator) {
      const m = /^\/@([A-Za-z0-9._]+)\/?$/.exec(location.pathname);
      if (m) creator = '@' + m[1];
    }
    return { url: url || location.href, creator };
  }

  const onFb = () => /(^|\.)facebook\.com$/i.test(location.hostname);
  const onTh = () => /(^|\.)threads\.(com|net)$/i.test(location.hostname);
  const onPin = () => /(^|\.)pinterest\.(com|co\.uk|ca|com\.au|de|fr|es|it|jp|com\.mx|pt|at|ch|ie|nz|se|dk|cl|co\.kr|ph)$/i.test(location.hostname);
  const onYt = () => /(^|\.)youtube\.com$/i.test(location.hostname) && !/^studio\./i.test(location.hostname);

  /** youtube.com: a Short's channel is the /@handle link in the channel bar nearest the element (none when unclear). */
  function postOfYt(el) {
    for (let e = el, i = 0; e && i < 14; e = e.parentElement, i++) {
      if (!e.querySelectorAll) continue;
      const bars = [...e.querySelectorAll('yt-reel-channel-bar-view-model a[href^="/@"]')];
      if (!bars.length) continue;
      const handles = [...new Set(bars.map((a) => (/^\/@([\w.-]+)/.exec(a.getAttribute('href') || '') || [])[1]).filter(Boolean))];
      return { url: location.href, creator: handles.length === 1 ? '@' + handles[0] : '' };
    }
    return { url: location.href, creator: '' };
  }

  /** Threads: the handle signed in (its own Profile link in the side navigation). */
  function whoamiTh() {
    for (const a of document.querySelectorAll('a[href^="/@"]')) {
      const m = /^\/@([A-Za-z0-9._]{1,30})\/?$/.exec((a.getAttribute('href') || '').split('?')[0]);
      if (!m || a.closest('article,[role=dialog],[data-pressable-container]')) continue;
      if (/^profile$/i.test(nameOf(a)) || (a.closest('nav,[role=navigation]') && /profile/i.test(nameOf(a) + ' ' + (a.querySelector('svg[aria-label]') || { getAttribute: () => '' }).getAttribute('aria-label')))) return m[1];
    }
    return null;
  }

  /** Threads: the thread an element belongs to, and who wrote it. */
  function postOfTh(el) {
    let url = '';
    let creator = '';
    const box = el.closest('[data-pressable-container],article');
    const link = box && box.querySelector('a[href*="/post/"]');
    if (link) {
      const m = /^\/@([A-Za-z0-9._]+)\/post\/([A-Za-z0-9_-]+)/.exec(link.getAttribute('href') || '');
      if (m) { url = location.origin + '/@' + m[1] + '/post/' + m[2]; creator = '@' + m[1]; }
    }
    const pm = /^\/@([A-Za-z0-9._]+)(\/post\/[A-Za-z0-9_-]+)?/.exec(location.pathname);
    if (!url && pm && pm[2]) url = location.origin + pm[0];
    if (!creator && pm) creator = '@' + pm[1];
    return { url: url || location.href, creator };
  }

  /** Pinterest: the profile signed in (the avatar link in the header). */
  function whoamiPin() {
    let a = document.querySelector('[data-test-id=header-profile] a[href],a[data-test-id=header-profile]');
    if (!a) a = [...document.querySelectorAll('a[href]')].find((x) => /^(your profile|profile)$/i.test(nameOf(x))) || null;
    const href = a ? (a.getAttribute('href') || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0] : '';
    const m = /^\/([A-Za-z0-9_]{3,30})\/?(_created\/|_saved\/)?$/.exec(href);
    return m && !/^(ideas|today|search|pin|settings|business|login|_)/i.test(m[1]) ? m[1] : null;
  }

  /** Pinterest: the Pin an element belongs to. */
  function postOfPin(el) {
    const pm = /^\/pin\/([A-Za-z0-9_-]+)/.exec(location.pathname);
    const card = el.closest('[data-test-id=pin],[data-grid-item],[role=listitem]');
    const link = card && card.querySelector('a[href*="/pin/"]');
    const url = link ? link.href.split('?')[0] : pm ? location.origin + pm[0] + '/' : location.href;
    return { url, creator: '' };
  }

  const onDc = () => DC;
  const DC_PATH = /^\/channels\/(@me|\d+)(?:\/(\d+))?/;

  /** Discord: the names the signed-in account goes by (the user area at the bottom left: user name, display name), lower case. */
  function dcNames() {
    const out = [];
    const area = document.querySelector('section[aria-label="User area"]') || document.querySelector('[class*="panels"]');
    if (!area) return out;
    const add = (s) => { s = clean(s).replace(/^@/, '').toLowerCase(); if (s && s.length <= 40 && out.indexOf(s) < 0) out.push(s); };
    const av = area.querySelector('[role=img][aria-label]');
    if (av) add((av.getAttribute('aria-label') || '').replace(/,[^,]*$/, ''));
    for (const e of area.querySelectorAll('[class*="panelTitle"],[class*="panelSubtext"],[class*="nameTag"] [class*="title"],[class*="username"]')) add(e.textContent);
    return out;
  }

  /** Discord: the user name signed in (the avatar in the user area is labelled "name, Online"). */
  function whoamiDc() {
    const area = document.querySelector('section[aria-label="User area"]') || document.querySelector('[class*="panels"]');
    const av = area && area.querySelector('[role=img][aria-label]');
    const n = av ? clean((av.getAttribute('aria-label') || '').replace(/,[^,]*$/, '')).replace(/^@/, '') : '';
    if (/^[A-Za-z0-9._]{2,32}$/.test(n)) return n;
    // No labelled avatar (seen on the live page, 2026-12-07): the name tag beside it holds the display name, the user
    // name and the status. A user name is lower case letters, digits, dots and underscores.
    if (!area) return null;
    const tag = area.querySelector('[class*="nameTag"]') || area;
    for (const e of tag.querySelectorAll('[class*="hovered"],[class*="panelSubtext"] *,[class*="username"]')) {
      const t = clean(e.textContent).replace(/^@/, '');
      if (!e.children.length && /^[a-z0-9._]{2,32}$/.test(t)) return t;
    }
    for (const t of clean(tag.innerText || tag.textContent).split(' ')) if (/^[a-z0-9._]{2,32}$/.test(t) && /[._0-9]/.test(t)) return t;
    return null;
  }

  /** Discord: who wrote a message (grouped messages carry no name of their own: the one above them does). */
  function dcAuthor(li) {
    let u = li.querySelector('[id^="message-username-"]');
    for (let p = li.previousElementSibling, i = 0; !u && p && i < 40; p = p.previousElementSibling, i++) u = p.querySelector ? p.querySelector('[id^="message-username-"]') : null;
    return u ? clean((u.querySelector('[class*="username"]') || u).textContent).replace(/^@/, '') : '';
  }

  /**
   * Discord: the conversation on screen. dm = a one-to-one chat; theirs / mine = messages on screen written by
   * someone else / by this account; known = the account's own names could be read (without them nobody can say whose
   * a message is). The main process only answers a DM somebody else wrote in first.
   */
  function dcChat() {
    const m = DC_PATH.exec(location.pathname);
    if (!m) return null;
    const names = dcNames();
    let theirs = 0, mine = 0, unknown = 0, tail = 0;
    for (const li of document.querySelectorAll('li[id^="chat-messages-"]')) {
      const who = dcAuthor(li).toLowerCase();
      if (!who) unknown++;
      else if (names.indexOf(who) >= 0) { mine++; tail++; }
      else { theirs++; tail = 0; }
    }
    const guild = m[1] === '@me' ? '' : m[1];
    const icon = guild ? document.querySelector('[data-list-item-id="guildsnav___' + guild + '"]') : null;
    const name = icon ? clean(icon.getAttribute('aria-label') || '').replace(/^\s*(\d+ mentions?,|unread,)\s*/i, '').slice(0, 80) : '';
    // Slow mode shows its wait under the box; a channel the account cannot write in has no box at all.
    const form = document.querySelector('main form');
    const slow = !!form && /slowmode is enabled|slow mode is enabled/i.test((form.parentElement || form).textContent || '');
    const box = !!document.querySelector('main form [role="textbox"]');
    return { dm: m[1] === '@me' && !!m[2], guild, channel: m[2] || '', theirs, mine, unknown, known: names.length > 0, tail, name, slow, box };
  }

  /** Discord: the message an element belongs to (its own link) or the channel it is in, and who wrote it. */
  function postOfDc(el) {
    const m = DC_PATH.exec(location.pathname);
    const chan = m ? location.origin + '/channels/' + m[1] + (m[2] ? '/' + m[2] : '') : location.href;
    const li = el.closest('li[id^="chat-messages-"]');
    const mid = li ? /-(\d+)$/.exec(li.id) : null;
    return { url: mid && m && m[2] ? chan + '/' + mid[1] : chan, creator: li ? dcAuthor(li) : '' };
  }

  /**
   * Discord is limiting the account or asking it to prove itself (a bar across the top, a dialog): the words it shows,
   * "" when there is nothing. The wordings come from Discord's own error list and from reports, not from a live page.
   */
  const DC_LIMIT = /something looks off with your account|we limited your access|limited access|verification required|you are being rate limited|enter the chill zone|too many new direct messages|opening direct messages too fast|access to joining new servers has been limited|you need to verify your account|send messages has been temporarily disabled|suspicious activity|your account has been (disabled|suspended)|account standing/i;
  function dcLimit() {
    const spots = document.querySelectorAll('[role="dialog"],[role="alert"],[role="alertdialog"],[class*="notice"],[class*="Notice"]');
    for (let i = 0; i < spots.length && i < 24; i++) {
      if (hidden(spots[i])) continue;
      const hit = DC_LIMIT.exec((spots[i].textContent || '').slice(0, 600));
      // The Standing page in the settings is the user's to read; its heading alone is not a notice.
      if (hit && !/^account standing$/i.test(hit[0])) return hit[0];
    }
    return '';
  }

  /**
   * Discord: the messages on screen, oldest first, as plain data (who, when, text, embeds, links, pictures), for
   * pulling picks, calls or deals out of a channel. Reading only. The element names come from Discord's web app as
   * documented by others, not from a live page: a message whose parts are not found still gives its whole text.
   */
  function dcFeed(max) {
    const out = [];
    const abs = (h) => { try { return new URL(h, location.href).href; } catch (e) { return ''; } };
    // A card's text keeps its lines: a list of picks or deals is one per line.
    const rows = (el, n) => {
      const out = [];
      let len = 0;
      for (const raw of String(el.innerText || el.textContent || '').split('\n')) {
        const line = clean(raw);
        if (!line) continue;
        if (len + line.length > n) { out.push(line.slice(0, Math.max(0, n - len))); break; }
        out.push(line);
        len += line.length + 1;
      }
      return out.join('\n');
    };
    // The picture as it was posted: the shown copy's address without its size and format settings (a signed address keeps its signature).
    const asPosted = (u) => {
      const i = u.indexOf('?');
      if (i < 0) return u;
      const keep = u.slice(i + 1).split('&').filter((p) => p && !/^(width|height|format|quality|size)=/i.test(p));
      return u.slice(0, i) + (keep.length ? '?' + keep.join('&') : '');
    };
    const onDiscord = (u) => /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net|images-ext-\d+\.discordapp\.net)\//i.test(u);
    for (const li of document.querySelectorAll('li[id^="chat-messages-"]')) {
      const idm = /-(\d+)$/.exec(li.id);
      if (!idm) continue;
      const body = li.querySelector('[id^="message-content-"]');
      const when = li.querySelector('time[datetime]');
      const embeds = [];
      for (const e of li.querySelectorAll('article[class*="embed"]')) {
        const title = e.querySelector('[class*="embedTitle"]');
        const desc = e.querySelector('[class*="embedDescription"]');
        const fields = e.querySelector('[class*="embedFields"]');
        const a = (title && (title.matches('a[href]') ? title : title.querySelector('a[href]'))) || e.querySelector('a[href]');
        embeds.push({
          title: title ? clean(title.textContent).slice(0, 200) : '',
          text: desc ? rows(desc, 3000) : title ? '' : rows(e, 3000),
          fields: fields ? rows(fields, 1500) : '',
          url: a ? abs(a.getAttribute('href')) : '',
        });
      }
      const links = [];
      const addLink = (a) => { const h = abs(a.getAttribute('href')); if (/^https?:/i.test(h) && links.indexOf(h) < 0 && links.length < 12) links.push(h); };
      if (body) for (const a of body.querySelectorAll('a[href]')) addLink(a);
      const images = [];
      // One picture has two addresses (the original and the copy shown): the same path means the same picture.
      const pathOfUrl = (u) => u.replace(/^https?:\/\/[^/]+/i, '').split('?')[0];
      const addImage = (u) => { if (/^https?:/i.test(u) && images.length < 10 && images.every((x) => pathOfUrl(x) !== pathOfUrl(u))) images.push(u); };
      // A picture is shown as a small copy served by Discord, beside a link to the original. The original is used
      // when Discord hosts it (an upload); a picture hosted elsewhere (a product photo in a card) is taken as
      // Discord's own copy, which is the one that can be saved. One address per picture.
      const done = [];
      for (const a of li.querySelectorAll('a[class*="originalLink"][href]')) {
        const href = abs(a.getAttribute('href'));
        const box = a.parentElement;
        const im = box ? box.querySelector('img[src]') : null;
        const shown = im ? asPosted(String(im.currentSrc || im.src || '')) : '';
        if (im) done.push(im);
        addImage(onDiscord(href) || !onDiscord(shown) ? href : shown);
      }
      for (const im of li.querySelectorAll('img[src]')) {
        if (done.indexOf(im) >= 0) continue;
        const cls = String(im.className || '') + ' ' + String((im.parentElement && im.parentElement.className) || '');
        if (/avatar|emoji|badge|icon/i.test(cls)) continue;
        const src = im.currentSrc || im.src || '';
        const big = (im.naturalWidth || im.width || 0) >= 80;
        if (!(big || /discordapp\.(com|net)\/(attachments|ephemeral-attachments|external)\//i.test(src))) continue;
        // The page shows a small copy: the same address without its size is the picture as it was posted.
        const full = asPosted(src);
        addImage(full);
      }
      const text = clean(body ? (body.innerText || body.textContent) : '').slice(0, 1800);
      const whole = body || embeds.length || images.length ? '' : clean(li.innerText || li.textContent).slice(0, 1800);
      out.push({ id: idm[1], who: dcAuthor(li), at: when ? (when.getAttribute('datetime') || '') : '', text: text || whole, embeds: embeds.slice(0, 5), links, images });
    }
    return out.slice(-(max || 80));
  }

  /** Discord's "are you human" box (hCaptcha) is showing. */
  function dcCaptcha() {
    for (const f of document.querySelectorAll('iframe[src*="hcaptcha"],iframe[src*="captcha"],iframe[title*="captcha" i]')) {
      const r = f.getBoundingClientRect();
      if (!hidden(f) && r.width > 120 && r.height > 80) return true;
    }
    return false;
  }

  /** Discord: the number of a server's icon in the server bar ("home" = direct messages), 0 when it is not there. */
  function byGuild(id) {
    const key = String(id).replace(/[^0-9a-z]/gi, '');
    const el = key ? document.querySelector('[data-list-item-id="guildsnav___' + key + '"]') : null;
    if (!el || hidden(el)) return 0;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 ? numOf(el) : 0;
  }

  /** Discord scrolls the chat inside the page, never the page itself: where it is and how far it goes. */
  function dcScroll() {
    const list = document.querySelector('main [data-list-id="chat-messages"]') || document.querySelector('main');
    for (let e = list; e && e !== document.body; e = e.parentElement) {
      const oy = getComputedStyle(e).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 4) return { y: Math.round(e.scrollTop), max: Math.max(0, Math.round(e.scrollHeight - e.clientHeight)) };
    }
    return null;
  }

  /** TikTok's security check (a slider puzzle or "verify it's you") is showing. */
  function captcha() {
    const el = document.querySelector('#captcha-verify-container-main-page,#tiktok-verify-ele,.captcha_verify_container,[id*=captcha-verify],[class*=captcha_verify],[class*=captcha-verify]');
    if (!el || hidden(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 40;
  }

  /** The element's own name for itself: X's data-testid, TikTok's data-e2e (TikTok puts it on the icon inside the button). */
  function idOf(el) {
    if (onPin()) return el.getAttribute('data-test-id') || (el.closest('[data-test-id]') || { getAttribute: () => '' }).getAttribute('data-test-id') || '';
    if (onTt()) {
      const own = el.getAttribute('data-e2e');
      if (own) return own;
      const inner = el.querySelector('[data-e2e]');
      if (inner) return inner.getAttribute('data-e2e') || '';
      const up = el.parentElement && el.parentElement.closest('[data-e2e]');
      return up ? up.getAttribute('data-e2e') || '' : '';
    }
    return el.getAttribute('data-testid') || (el.closest('[data-testid]') || { getAttribute: () => '' }).getAttribute('data-testid') || '';
  }

  /**
   * The thread a comment, reply or message from this element goes into (the per-thread cap counts by it): a DM page's
   * chat; on X and Threads the post at the top of the conversation on screen (a back-and-forth is many posts, one
   * conversation); elsewhere the post itself.
   */
  function threadOf(el, post) {
    const p = location.pathname;
    // Discord: a channel (or a DM chat) is one long conversation, so the cap counts what went into it today.
    if (onDc()) {
      const d = new Date();
      return post.url.replace(/^(https:\/\/[^/]+\/channels\/[^/]+\/\d+).*$/, '$1') + '#' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    // Direct messages: the chat open on the page.
    if (/^\/(direct|messages|i\/chat|inbox|latest\/inbox)(\/|$)/i.test(p) || /(^|\.)messenger\.com$/i.test(location.hostname)) {
      const q = new URLSearchParams(location.search);
      const id = q.get('u') || q.get('selected_item_id') || q.get('thread_id') || q.get('asset_id') || '';
      const tt = onTt() ? document.querySelector('[data-e2e=chat-uniqueid],[data-e2e=chat-nickname]') : null;
      return location.origin + p.replace(/\/$/, '') + (id ? '#' + id : '') + (tt ? '#@' + clean(tt.textContent).replace(/^@/, '') : '');
    }
    // On the account's own post every commenter is their own thread (2 each), so it can still answer many people.
    const mine = (root, rootBy, who, me) => (me && rootBy && rootBy.toLowerCase() === me.toLowerCase() && who && who.toLowerCase() !== rootBy.toLowerCase() ? root + '#' + who.toLowerCase() : root);
    if (onX()) {
      const dlg = el.closest('[role=dialog]');
      if (dlg || /^\/[A-Za-z0-9_]{1,15}\/status\/\d+/.test(p)) {
        const scope = dlg || document.querySelector('[data-testid=primaryColumn]') || document;
        const arts = [...scope.querySelectorAll('article')].filter((a) => a.querySelector('a[href*="/status/"] time'));
        const by = (a) => { const w = a && a.querySelector('[data-testid=User-Name] a[href^="/"]'); const m = w && /^\/([A-Za-z0-9_]{1,15})$/.exec(w.getAttribute('href') || ''); return m ? m[1] : ''; };
        if (arts.length) {
          const root = arts[0].querySelector('a[href*="/status/"] time').closest('a').href.replace(/^(https:\/\/[^/]+\/[^/]+\/status\/\d+).*$/, '$1');
          // Who is being answered: the post this element sits in, else the last one in the reply dialog, else the page's.
          const who = el.closest('article') ? by(el.closest('article')) : dlg ? by(arts[arts.length - 1]) : (post.creator || '').replace(/^@/, '');
          return mine(root, by(arts[0]), who, whoamiX());
        }
      }
      const r = xReplyTarget(el);
      if (r) return mine(r.root, r.rootBy, r.who, whoamiX());
      // A reply box whose post is not known is no thread at all: better uncounted than every reply in one bucket.
      return /\/compose\/post/.test(post.url) ? '' : post.url;
    }
    if (onTh() && /^\/@[^/]+\/post\//.test(p)) {
      for (const a of document.querySelectorAll('[data-pressable-container] a[href*="/post/"]')) {
        const m = /^\/@([A-Za-z0-9._]+)\/post\/([A-Za-z0-9_-]+)/.exec(a.getAttribute('href') || '');
        if (m) return mine(location.origin + '/@' + m[1] + '/post/' + m[2], m[1], (post.creator || '').replace(/^@/, ''), whoamiTh());
      }
    }
    return post.url;
  }

  /** How many words the post around an element has (its reading time; 0 when no post is found). */
  function postWords(el) {
    const box = el.closest('article, [role=article], [data-pressable-container="true"], [data-test-id="pin"], [data-grid-item="true"], li[id^="chat-messages-"]');
    const text = box ? clean(box.innerText || '') : '';
    return text ? Math.min(400, text.split(' ').length) : 0;
  }

  /** The post an element belongs to (for the session log): its link and creator. */
  function postOf(el) {
    if (onX()) return postOfX(el);
    if (onTt()) return postOfTt(el);
    if (onTh()) return postOfTh(el);
    if (onPin()) return postOfPin(el);
    if (onDc()) return postOfDc(el);
    if (onFb()) return { url: location.href, creator: '' };
    if (onYt()) return postOfYt(el);
    const art = el.closest('article') || el.closest('[role=dialog]') || document;
    let url = '';
    const link = art.querySelector('a[href*="/p/"],a[href*="/reel/"],a[href*="/reels/"]');
    if (/\/(p|reel|reels)\/[A-Za-z0-9_-]+/.test(location.pathname)) url = location.href;
    else if (link) url = link.href;
    let creator = '';
    // A profile's own buttons (its header: Follow, Message) belong to the profile the page is.
    const own = art === document && el.closest('header') ? /^\/([A-Za-z0-9._]{1,30})\/?$/.exec(location.pathname) : null;
    if (own && !/^(explore|reels|direct|accounts|stories|p|reel)$/i.test(own[1])) creator = '@' + own[1];
    else for (const a of art.querySelectorAll('a[href^="/"]')) {
      const m = /^\/([A-Za-z0-9._]{1,30})\/$/.exec(a.getAttribute('href') || '');
      if (m && clean(a.innerText).toLowerCase() === m[1].toLowerCase()) { creator = '@' + m[1]; break; }
    }
    return { url: url || location.href, creator };
  }

  function snap(full) {
    // A number keeps meaning the same element for as long as this page stays open (it used to restart at 1 on
    // every listing, so every listing was all new text and a number from the listing before could point at
    // something else). A new page, or a very long scroll, starts the numbers again.
    M.els = new Map();
    if (location.pathname !== M.path || M.n > 1200) { M.path = location.pathname; M.n = 0; M.ids = new WeakMap(); M.desc = new Map(); }
    const lines = [];
    let chars = 0, more = 0;
    const maxLines = full ? 420 : 260, maxChars = full ? 26000 : 14000;
    const margin = full ? 1e7 : 0;
    const push = (s) => { if (lines.length >= maxLines || chars > maxChars) { more++; return; } lines.push(s); chars += s.length + 1; };

    let root = document.body, modal = null;
    // An alert dialog ("Save post?", "Discard?") can be a zero-size wrapper around its visible box: its contents decide.
    const sized = (d) => { const r = d.getBoundingClientRect(); return r.width > 40 && r.height > 40; };
    const dialogs = [...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog[open]')].filter((d) => !hidden(d) && (sized(d) || (d.getAttribute('role') === 'alertdialog' && [...d.querySelectorAll('div')].some(sized))));
    if (dialogs.length) {
      const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      modal = dialogs.reverse().find((d) => d.getAttribute('aria-modal') === 'true' || (top && d.contains(top))) || null;
      if (modal) root = modal;
    }

    function emit(el, r) {
      const role = roleOf(el);
      const name = nameOf(el);
      const tag = el.tagName.toLowerCase();
      const field = role === 'textbox' || role === 'searchbox' || role === 'combobox';
      if (!name && !field && role !== 'checkbox' && role !== 'radio' && role !== 'switch') return;
      const id = numOf(el);
      let s = '[' + id + '] ' + role + ' "' + cut(name, 90) + '"';
      if (field) {
        const v = clean(valueOf(el));
        if (v) s += el.type === 'password' ? ' value=(hidden)' : ' value="' + cut(v, 140) + '"';
      }
      if (tag === 'a') {
        // The open page's own origin, tracking parameters and a link that only repeats its own name are left out (token
        // swarm 2026-12-12). Other hosts stay whole (a youtube.com link on Studio, an x.com link in Discord) and so do ids
        // such as ?v= and ?id= (release audit).
        const raw = el.getAttribute('href') || '';
        let h = raw;
        if (raw && raw.charAt(0) !== '#' && !/^javascript:/i.test(raw)) {
          try {
            const u = new URL(raw, location.href);
            ['pp', 'si', 'igsh', 'igshid', '__tn__', 'is_from_webapp', 'sender_device', 'ref_src', 'ref_url', 'fbclid', 'feature', 'xmt', 'mibextid', 'rdid', 'share_url'].forEach(function (k) { u.searchParams.delete(k); });
            Array.from(u.searchParams.keys()).forEach(function (k) { if (/^(utm_|__cft__|embeds_)/.test(k)) u.searchParams.delete(k); });
            const q = u.searchParams.toString();
            h = (u.origin === location.origin ? '' : u.origin) + u.pathname + (q ? '?' + q : '');
          } catch (e) {
            h = raw;
          }
        }
        const tailPart = h.split('?')[0].replace(/\/$/, '').split('/').pop() || '';
        const echoes = !!tailPart && tailPart.toLowerCase().replace(/^@/, '') === name.toLowerCase().replace(/^@/, '').trim();
        if (h && h !== '#' && !echoes) s += ' -> ' + cut(h, 70);
      }
      const st = [];
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') st.push('disabled');
      if (el.getAttribute('aria-pressed') === 'true') st.push('pressed');
      if (el.getAttribute('aria-selected') === 'true') st.push('selected');
      const ex = el.getAttribute('aria-expanded');
      if (ex === 'true') st.push('expanded');
      if ((role === 'checkbox' || role === 'radio' || role === 'switch') && (el.checked || el.getAttribute('aria-checked') === 'true')) st.push('checked');
      if (deepActive() === el) st.push('focused');
      if (st.length) s += ' (' + st.join(', ') + ')';
      push(s);
    }

    function media(el) {
      const out = [];
      const list = el.matches('img,video') ? [el] : el.querySelectorAll('img[alt],video');
      for (const m of list) {
        if (m.tagName === 'IMG') { const a = clean(m.alt); if (a && a.length > 3) out.push('image: ' + cut(a, 200)); }
        else if (isFinite(m.duration) && m.duration > 0) out.push('video ' + (m.paused ? 'paused' : 'playing') + ' ' + Math.floor(m.currentTime) + 's of ' + Math.round(m.duration) + 's' + (m.muted ? ', muted' : ''));
      }
      return out;
    }

    const anyShadow = [...document.querySelectorAll('*')].some((e) => e.shadowRoot);
    const memo = new Map();
    /** Parts of the page already listed (or left out): walk passes them by. */
    const skip = new Set();
    const rootHas = (root) => !!root.querySelector(INTER) || [...root.querySelectorAll('*')].some((h) => h.shadowRoot && rootHas(h.shadowRoot));
    /** Anything clickable or typeable inside el (through shadow roots). */
    const hasI = (el) => {
      if (!anyShadow) return !!el.querySelector(INTER);
      let v = memo.get(el);
      if (v === undefined) {
        v = (el.shadowRoot ? rootHas(el.shadowRoot) : false) || rootHas(el);
        memo.set(el, v);
      }
      return v;
    };

    function walk(el, inside) {
      if (skip.has(el)) return;
      const tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg' || tag === 'template') return;
      if (hidden(el)) {
        // A tick box the page hides to draw its own: listed where its drawn box or its label is.
        const sub = tickStand(el);
        if (sub) { const sr = sub.getBoundingClientRect(); if (inView(sr, margin) && (full || onTop(sub, sr))) emit(el, sr); }
        return;
      }
      if (tag === 'slot' || getComputedStyle(el).display === 'contents') {
        for (const c of kidsOf(el)) {
          if (c.nodeType === 1) walk(c, inside);
          else if (c.nodeType === 3 && !inside) { const t = clean(c.nodeValue); if (t) push(cut(t, 300)); }
        }
        return;
      }
      const r = el.getBoundingClientRect();
      if (tag === 'iframe') {
        if (!inside && inView(r, margin) && r.width > 150 && r.height > 150) {
          let host = '';
          try { host = new URL(el.src, location.href).hostname; } catch (e) { host = ''; }
          push('frame' + (host ? ' from ' + host : '') + ': its content is in a separate frame and is not listed here');
        }
        return;
      }
      if (!full && r.height > 0 && (r.bottom < -1500 || r.top > innerHeight + 1500)) return;
      const role = el.getAttribute('role') || '';

      // Discord: every message gets a number. Clicking it only points the mouse at it, which is what shows its
      // Reply / Add Reaction buttons (they are not on the page until then).
      if (DC && !inside && tag === 'li' && /^chat-messages-/.test(el.id) && inView(r, margin)) push('[' + numOf(el) + '] message');

      if (el.matches(INTER)) {
        const sub = tickStand(el);
        const sr = sub ? sub.getBoundingClientRect() : r;
        if (inView(sr, margin) && (full || onTop(sub || el, sr))) emit(el, sr);
        for (const c of el.children) walk(c, true);
        return;
      }
      if (!inside && inView(r, margin)) {
        if ((tag === 'article' || role === 'article') && !DC) push('--- post ---');
        else if (role === 'alert' || role === 'status') { const t = clean(el.innerText); if (t) { push('notice: ' + cut(t, 300)); return; } }
      }
      if (!el.shadowRoot && !hasI(el)) {
        if (inside || !inView(r, margin)) return;
        const t = clean(el.innerText);
        const head = /^h[1-4]$/.test(tag) || role === 'heading';
        if (t) push((head ? '## ' : '') + cut(t, full ? 1500 : 500));
        for (const m of media(el)) push(m);
        return;
      }
      for (const c of kidsOf(el)) {
        if (c.nodeType === 1) walk(c, inside);
        else if (c.nodeType === 3 && !inside) { const t = clean(c.nodeValue); if (t && inView(r, margin)) push(cut(t, 300)); }
      }
    }
    // Discord is one screen of many panes (servers, channels, chat, members). What floats on top and the chat are
    // listed first, the member list only in a full listing, so a long channel list never pushes the chat out.
    if (DC && !modal) {
      const first = [];
      for (const l of document.querySelectorAll('[class*="layerContainer"]')) if (l.children.length) first.push(l);
      const head = document.querySelector('section[aria-label="Channel header"]');
      if (head) first.push(head);
      const chat = document.querySelector('main');
      if (chat) first.push(chat);
      for (const p of first) {
        if (skip.has(p)) continue;
        walk(p, false);
        skip.add(p);
      }
      if (!full) for (const m of document.querySelectorAll('aside,[class*="membersWrap"]')) skip.add(m);
      if (first.length) push('--- servers and channels ---');
    }
    walk(root, false);
    // Suggestion lists and menus opened from a dialog are often rendered outside it (a portal on <body>):
    // list the ones on top of the page too.
    if (modal) {
      const pops = [];
      for (const c of document.body.children) {
        if (c === modal || c.contains(modal) || modal.contains(c) || hidden(c)) continue;
        const rr = c.getBoundingClientRect();
        if (rr.width < 40 || rr.height < 20) continue;
        const cands = c.matches('[role=listbox],[role=menu]') ? [c] : [...c.querySelectorAll('[role=listbox],[role=menu]')];
        if (!cands.length) {
          const hit = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, rr.left + rr.width / 2)), Math.min(innerHeight - 1, Math.max(0, rr.top + Math.min(rr.height, 200) / 2)));
          if (hit && c.contains(hit) && c.querySelector(INTER)) cands.push(c);
        }
        for (const p of cands) if (!pops.some((q) => q.contains(p))) pops.push(p);
      }
      for (const p of pops.slice(0, 3)) {
        push('--- popup ---');
        walk(p, false);
      }
    }

    const se = document.scrollingElement || document.documentElement;
    const dcs = DC ? dcScroll() : null;
    return {
      url: location.href,
      title: document.title,
      y: dcs ? dcs.y : Math.round(se.scrollTop),
      max: dcs ? dcs.max : Math.max(0, Math.round(se.scrollHeight - innerHeight)),
      w: innerWidth,
      h: innerHeight,
      modal: modal ? (cut(clean(modal.getAttribute('aria-label') || (modal.querySelector('h1,h2,[role=heading]') || {}).textContent || ''), 60) || 'dialog') : '',
      lang: document.documentElement.lang || '',
      me: /(^|\.)instagram\.com$/i.test(location.hostname) ? whoami() : onX() ? whoamiX() : onTt() ? whoamiTt() : onTh() ? whoamiTh() : onPin() ? whoamiPin() : onDc() ? whoamiDc() : null,
      captcha: onTt() ? captcha() : onDc() ? dcCaptcha() : false,
      limit: onDc() ? dcLimit() : '',
      dc: onDc() ? dcChat() : null,
      channel: channel(),
      // X: whether the posts on screen still carry the hidden button names the hub counts by.
      xPosts: onX() ? document.querySelectorAll('article').length : 0,
      xNamed: onX() ? document.querySelectorAll('article [data-testid=like], article [data-testid=unlike]').length : 0,
      lines,
      more,
    };
  }

  /** Where to click for a numbered element, and what it is (the main process decides whether the click is allowed). */
  function target(ref) {
    const was = M.els.get(ref);
    const el = elOf(ref);
    if (!el) return { gone: true };
    const refound = el !== was;
    // A tick box drawn by the page is clicked on its drawn box or its label.
    const sub = tickStand(el);
    const at = sub || el;
    let r = at.getBoundingClientRect();
    if (r.top < 50 || r.bottom > innerHeight - 10) { at.scrollIntoView({ block: 'center', inline: 'nearest' }); r = at.getBoundingClientRect(); }
    if (r.width < 1 || r.height < 1) return { gone: true };
    const onIt = (px, py) => { const h = deepAt(px, py); return !h || within(at, h) || within(h, at) || within(el, h); };
    let x = r.left + r.width * (0.35 + Math.random() * 0.3);
    let y = r.top + r.height * (0.35 + Math.random() * 0.3);
    const spot = sub ? tickSpot(el, sub) : null;
    if (spot) [x, y] = spot;
    let top = deepAt(x, y);
    // Something floats over that spot (X's Messages / Grok panels sit over the Post button in a short window): bring
    // the element to the middle of the screen, then click any spot of it that is really on top. Covered only when no
    // part of it can be reached.
    if (!onIt(x, y)) {
      at.scrollIntoView({ block: 'center', inline: 'nearest' });
      r = at.getBoundingClientRect();
      const spots = [];
      for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) spots.push([r.left + r.width * fx, r.top + r.height * fy]);
      const free = spots.find(([px, py]) => px >= 0 && py >= 0 && px < innerWidth && py < innerHeight && onIt(px, py));
      if (free) [x, y] = free;
      else [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      top = deepAt(x, y);
    }
    const covered = top && !(within(at, top) || within(top, at) || within(el, top));
    const tag = el.tagName.toLowerCase();
    const role = roleOf(el);
    const dlg = el.closest('[role=dialog],dialog');
    const texts = deepAll(FIELDS)
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && e.type !== 'password'; })
      .map((e) => ({ name: nameOf(e), value: clean(valueOf(e)), dlg: !!e.closest('[role=dialog],dialog') }))
      .filter((t) => t.value && !/search/i.test(t.name));
    const post = postOf(el);
    return {
      x, y,
      name: nameOf(el),
      role,
      tag,
      type: (el.type || '').toLowerCase(),
      href: tag === 'a' ? el.href : '',
      covered: covered ? cut(nameOf(top) || top.tagName.toLowerCase(), 60) : '',
      dialog: dlg ? clean(dlg.getAttribute('aria-label') || (dlg.querySelector('h1,h2,[role=heading]') || {}).textContent || '') : '',
      dialogText: dlg ? cut(clean(dlg.innerText), 400) : '',
      testid: idOf(el),
      refound,
      words: postWords(el),
      pressed: el.getAttribute('aria-pressed') === 'true',
      texts,
      editable: role === 'textbox' || role === 'searchbox' || role === 'combobox',
      value: role === 'textbox' || role === 'searchbox' || role === 'combobox' ? clean(valueOf(el)) : '',
      lang: document.documentElement.lang || '',
      url: location.href,
      postUrl: post.url,
      creator: post.creator,
      thread: threadOf(el, post),
      dc: onDc() ? dcChat() : null,
    };
  }

  /** Mark the file picker that belongs to a numbered element (inside it, or in the nearest box around it). */
  function markFile(ref) {
    const el = elOf(ref);
    if (!el) return false;
    for (const old of document.querySelectorAll('[data-mk-pick]')) old.removeAttribute('data-mk-pick');
    let box = el;
    for (let i = 0; i < 7 && box; i++, box = box.parentElement) {
      const inputs = box.matches('input[type=file]') ? [box] : [...box.querySelectorAll('input[type=file]')];
      if (inputs.length === 1) { inputs[0].setAttribute('data-mk-pick', '1'); return true; }
      if (inputs.length > 1) return false;
    }
    return false;
  }

  /**
   * The number of the first visible, enabled control whose name matches (a button the main process presses itself,
   * such as an uploader's "Add Video"). 0 when there is none.
   */
  function byName(src, kind) {
    const re = new RegExp(src, 'i');
    for (const el of deepAll(INTER)) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || !re.test(nameOf(el))) continue;
      // kind 'field' = only a box to type in, 'press' = only something to press; both must be on screen and on top.
      if (kind) {
        const role = roleOf(el);
        const field = role === 'textbox' || role === 'searchbox' || role === 'combobox';
        if ((kind === 'field') !== field || !inView(r, 0) || !onTop(el, r)) continue;
      }
      return numOf(el);
    }
    return 0;
  }

  /**
   * The number of a link on screen that leads to this path of the site (a side bar entry, a name in the feed, a
   * search result), so the main process can get there with a click the way a person does. 0 when no such link shows.
   */
  function byHref(path, search) {
    const norm = (p) => { const s = p.toLowerCase().replace(/\/+$/, ''); return s || '/'; };
    const site = (h) => h.replace(/^www\./, '').replace(/^threads\.net$/, 'threads.com');
    const want = norm(path);
    let best = null, bestScore = -1;
    for (const el of deepAll('a[href]')) {
      let u;
      try { u = new URL(el.href, location.href); } catch (e) { continue; }
      if (site(u.hostname) !== site(location.hostname) || norm(u.pathname) !== want) continue;
      if (search && u.search !== search) continue;
      if (el.target === '_blank' || hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (!inView(r, 0) || !onTop(el, r)) continue;
      // Whole on screen (no jump needed to reach it) first, then the site's own navigation.
      let score = 0;
      if (r.top >= 50 && r.bottom <= innerHeight - 10) score += 2;
      if (el.closest('nav,[role=navigation]')) score += 1;
      if (score > bestScore) { best = el; bestScore = score; }
    }
    return best ? numOf(best) : 0;
  }

  /** The dialog on top of the page, if any: its name, whether something was typed or picked in it. */
  function dialogState() {
    const ds = [...document.querySelectorAll('[role=dialog],dialog[open]')].filter((d) => !hidden(d) && d.getBoundingClientRect().width > 200);
    const d = ds.pop();
    if (!d) return null;
    const typed = [...d.querySelectorAll(FIELDS)].some((e) => e.type !== 'search' && clean(valueOf(e)));
    return {
      name: cut(clean(d.getAttribute('aria-label') || (d.querySelector('h1,h2,[role=heading]') || {}).textContent || ''), 60),
      typed,
      files: !!d.querySelector('input[type=file]'),
    };
  }

  /** Select all text in a field (input, textarea or rich editor) so the next Backspace empties it. */
  function selectAll(ref) {
    const el = elOf(ref);
    if (!el) return false;
    if (typeof el.select === 'function') { el.focus(); el.select(); return true; }
    const ed = el.isContentEditable ? el : el.querySelector('[contenteditable=true],[contenteditable=""]');
    if (!ed) return false;
    ed.focus();
    const range = document.createRange();
    range.selectNodeContents(ed);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  /** The element's name now (to see whether Like became Unlike). */
  function nameNow(ref) {
    const el = M.els.get(ref);
    return el && el.isConnected ? nameOf(el) : null;
  }

  /** What has the keyboard focus (Enter in a text box can submit it). */
  function focus() {
    const el = deepActive();
    if (!el || el === document.body) return { editable: false };
    const role = roleOf(el);
    const editable = role === 'textbox' || role === 'searchbox' || role === 'combobox';
    const name = nameOf(el);
    const dlg = el.closest('[role=dialog],dialog');
    const post = postOf(el);
    return {
      editable,
      name,
      value: editable ? clean(valueOf(el)) : '',
      search: role === 'searchbox' || /search/i.test(name + ' ' + (el.type || '')),
      multiline: el.tagName === 'TEXTAREA' || el.isContentEditable,
      dialog: dlg ? clean(dlg.getAttribute('aria-label') || '') : '',
      url: location.href,
      postUrl: post.url,
      creator: post.creator,
      thread: threadOf(el, post),
      lang: document.documentElement.lang || '',
      dc: onDc() ? dcChat() : null,
    };
  }

  // Instagram's last step before Share: the switch that labels the post as made with AI (it can sit under
  // "Advanced settings", which starts closed), and whether it is on.
  const AI_LABEL = /\bAI\b.{0,40}(label|generated|info|content)|(label|generated|made|created).{0,30}\bAI\b/i;
  function aiLabel() {
    const boxes = [...document.querySelectorAll('[role=dialog] input[type=checkbox],[role=dialog] [role=switch],[role=dialog] [role=checkbox]')].filter((el) => { const r = (el.parentElement || el).getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    // The line a switch sits in: its own name, else the nearest box around it that has words.
    const line = (el) => {
      let s = nameOf(el);
      let p = el.parentElement;
      for (let i = 0; i < 5 && p && !AI_LABEL.test(s); i++, p = p.parentElement) { const w = clean(p.innerText || ''); if (w) { if (w.length <= 300) s = s + ' ' + w; break; } }
      return clean(s);
    };
    for (const el of boxes) {
      const n = line(el);
      if (!AI_LABEL.test(n)) continue;
      return { found: true, on: !!el.checked || el.getAttribute('aria-checked') === 'true', advanced: 'open', name: n.slice(0, 70) };
    }
    const dlg = document.querySelector('[role=dialog]');
    const all = dlg ? clean(dlg.innerText || '') : '';
    const open = boxes.length > 0 || /hide like|view counts|turn off commenting/i.test(all);
    return { found: false, on: false, advanced: !/advanced settings/i.test(all) ? 'none' : open ? 'open' : 'closed', name: '' };
  }

  /**
   * TikTok Studio's AI-generated content switch (2026-12-16: the AI could not reach it, it sits under "Show more" in
   * the upload form, which is no dialog). Anywhere on the page: found, on, its name, and where to click it.
   */
  function aiSwitch() {
    const boxes = deepAll('input[type=checkbox],[role=switch],[role=checkbox]').filter((el) => { const r = (el.parentElement || el).getBoundingClientRect(); return r.width > 0 && r.height > 0 && !hidden(el.parentElement || el); });
    for (const el of boxes) {
      let n = nameOf(el);
      let p = el.parentElement;
      for (let i = 0; i < 6 && p && !AI_LABEL.test(n); i++, p = p.parentElement) { const w = clean(p.innerText || ''); if (w && w.length <= 300) n = n + ' ' + w; else if (w) break; }
      n = clean(n);
      if (!AI_LABEL.test(n)) continue;
      // A hidden checkbox under a drawn switch: click what is drawn.
      const own = el.getBoundingClientRect();
      const vis = own.width >= 6 && own.height >= 6 ? el : el.parentElement || el;
      vis.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = vis.getBoundingClientRect();
      const on = !!el.checked || el.getAttribute('aria-checked') === 'true' || /\b(checked|on)\b/i.test(String((vis.className && vis.className.baseVal !== undefined ? vis.className.baseVal : vis.className) || ''));
      return { found: true, on, name: n.slice(0, 80), x: r.left + r.width / 2, y: r.top + r.height / 2, top: onTop(vis, r) };
    }
    return { found: false, on: false, name: '', x: 0, y: 0, top: false };
  }

  /** The caption / description box of an upload, by its name (else by the text it holds): where to click it, and what it holds. */
  function captionBox(src, value) {
    const re = new RegExp(src, 'i');
    const all = deepAll(FIELDS).filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && e.type !== 'password' && !hidden(e) && !/search/i.test(nameOf(e)); });
    const inDlg = all.filter((e) => e.closest('[role=dialog],dialog'));
    const pool = inDlg.length ? inDlg : all;
    const el = pool.find((e) => re.test(nameOf(e))) || (value ? pool.find((e) => clean(valueOf(e)) === value) : null);
    if (!el) return { ok: false, value: '' };
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    M.cap = el;
    const r = el.getBoundingClientRect();
    return { ok: true, x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60), clear: inView(r, 0) && onTop(el, r), value: clean(valueOf(el)) };
  }
  /** The caret at the very end of that box, with the focus in it. */
  function captionEnd() {
    const el = M.cap;
    if (!el || !el.isConnected) return { ok: false, value: '' };
    if (typeof el.setSelectionRange === 'function') {
      el.focus();
      const n = String(el.value || '').length;
      try { el.setSelectionRange(n, n); } catch (e) {}
    } else {
      const ed = el.isContentEditable ? el : el.querySelector('[contenteditable=true],[contenteditable=""]') || el;
      ed.focus();
      const range = document.createRange();
      range.selectNodeContents(ed);
      range.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    const a = deepActive();
    return { ok: !!a && (within(el, a) || within(a, el)), value: clean(valueOf(el)) };
  }

  /** Inside a pop-up: a dialog, or a large fixed box over the page (TikTok's cover editor has no dialog role). */
  function inModal(el) {
    for (let p = el; p && p !== document.body && p.nodeType === 1; p = p.parentElement) {
      if (p.matches('[role=dialog],dialog,[aria-modal=true]')) return true;
      if (getComputedStyle(p).position === 'fixed') {
        const r = p.getBoundingClientRect();
        if (r.width > 280 && r.height > 180) return true;
      }
    }
    return false;
  }

  /**
   * Where a piece of text that works as a control sits (TikTok's "Edit cover", which is no button to a screen reader,
   * so it is never numbered in a listing): the deepest visible element whose whole text matches, the last one in the
   * page (a pop-up's comes after the page's). modal = only inside a pop-up. Scrolled into view first. null = none.
   */
  function textSpot(src, modal) {
    const re = new RegExp(src, 'i');
    const hit = (el) => { const t = clean(el.innerText || ''); return !!t && t.length <= 40 && re.test(t); };
    let best = null;
    for (const el of deepAll('div,span,button,a,p,label,li,[role=tab],[role=button]')) {
      if (!hit(el) || [...el.children].some(hit) || hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (modal && !inModal(el)) continue;
      best = el;
    }
    if (!best) return null;
    let r = best.getBoundingClientRect();
    if (!inView(r, 0) || r.top < 40 || r.bottom > innerHeight - 20) { best.scrollIntoView({ block: 'center', inline: 'nearest' }); r = best.getBoundingClientRect(); }
    if (!onTop(best, r)) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /**
   * TikTok's hashtag suggestions under the caption box. phase 'before' (just before the tag is typed) notes what
   * already reads as that tag (the "History" list, the preview); 'after' gives the new row for exactly that tag near
   * the box, the top one, or null. TikTok makes a typed tag a real hashtag only when it is picked from that list.
   */
  function tagPick(tag, phase) {
    const want = String(tag).toLowerCase().replace(/^#/, '');
    const ed = deepActive();
    const box = ed && ed.closest ? ed.closest('[contenteditable=true],[contenteditable=""]') || ed : null;
    if (!box) return null;
    M.tagEd = box;
    const is = (el) => {
      const t = clean(el.innerText || '').toLowerCase();
      const m = /^#?\s*([\p{L}\p{N}_]+)(\s|$)/u.exec(t);
      return !!m && m[1] === want && t.length <= want.length + 32;
    };
    const er = box.getBoundingClientRect();
    const found = [];
    for (const el of deepAll('div,span,li,p,a,[role=option]')) {
      if (within(box, el) || !is(el) || [...el.children].some(is) || hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      found.push(el);
    }
    if (phase === 'before') { M.tagBefore = new Set(found); return null; }
    let best = null;
    for (const el of found) {
      if (M.tagBefore && M.tagBefore.has(el)) continue;
      const row = el.closest('[role=option],li') || el;
      const r = row.getBoundingClientRect();
      // Under (or over) the box, in its column: the preview of the post on the right also shows the tags.
      if (r.top < er.top - 420 || r.top > er.bottom + 480 || r.right < er.left - 40 || r.left > er.right + 40) continue;
      if (!inView(r, 0) || !onTop(row, r)) continue;
      if (!best || r.top < best.top) best = r;
    }
    return best ? { x: best.left + Math.min(best.width / 2, 120), y: best.top + best.height / 2 } : null;
  }
  /** The text in the caption box tagPick last looked at (raw, to see the space after a picked tag). */
  function tagText() {
    const el = M.tagEd;
    return el && el.isConnected ? String(el.innerText || el.value || '').replace(/ /g, ' ') : null;
  }
  /** The focus back in that box, with the caret at its end (after a click on the list moved it). */
  function tagRefocus() {
    const el = M.tagEd;
    if (!el || !el.isConnected) return false;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }

  window.__mk = { v: '__MK_VERSION__', captionBox, captionEnd, aiLabel, aiSwitch, snap, target, nameNow, focus, captcha, selectAll, markFile, byName, byHref, byGuild, dcCaptcha, dcLimit, dcFeed, dialogState, textSpot, tagPick, tagText, tagRefocus };
})();
`;

/** djb2 of the script, so a changed script replaces the copy already in an open page. */
function version(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export const PAGE_SCRIPT = RAW.split('__MK_VERSION__').join(version(RAW));
