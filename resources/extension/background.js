// Krypt Marketo — Chrome extension (service worker).
//
// Lets the Krypt Marketo app on this computer use Instagram, X, TikTok, Facebook, Threads, Pinterest, Discord, and YouTube
// Studio for uploading Shorts, in THIS Chrome profile: same cookies, same
// device, same fingerprint as when you use them yourself. It holds no rules of
// its own beyond "these sites only": what an AI may do (daily limits,
// approvals, watch-only) is decided by the app.
//
//   Marketo app ⇄ native messaging host ⇄ this worker ⇄ one tab per site
//
// It only talks to the Marketo app installed on this computer (Chrome starts
// the app's helper itself; no network port is opened), and it only ever
// touches its own tabs (one per site), and only while each is on its own site.
'use strict';

const HOST = 'cc.krypt.marketo';
/** The sites the app may use, each in a tab of its own. */
const SITES = {
  instagram: {
    home: 'https://www.instagram.com/',
    host: /(^|\.)instagram\.com$/i,
    cookieUrl: 'https://www.instagram.com/',
  },
  youtube: {
    home: 'https://studio.youtube.com/',
    host: /(^|\.)youtube\.com$/i,
    cookieUrl: 'https://www.youtube.com/',
  },
  x: {
    home: 'https://x.com/home',
    host: /(^|\.)(x|twitter)\.com$/i,
    cookieUrl: 'https://x.com/',
  },
  tiktok: {
    home: 'https://www.tiktok.com/foryou',
    host: /(^|\.)tiktok\.com$/i,
    cookieUrl: 'https://www.tiktok.com/',
  },
  facebook: {
    home: 'https://www.facebook.com/',
    host: /(^|\.)facebook\.com$/i,
    cookieUrl: 'https://www.facebook.com/',
  },
  threads: {
    home: 'https://www.threads.com/',
    host: /(^|\.)threads\.(com|net)$/i,
    cookieUrl: 'https://www.threads.com/',
  },
  pinterest: {
    home: 'https://www.pinterest.com/',
    // Pinterest's country domains too (it sends some countries there); each one is also in the manifest (1.1.2).
    host: /(^|\.)pinterest\.(com|co\.uk|ca|com\.au|de|fr|es|it|jp|com\.mx|pt|at|ch|ie|nz|se|dk|cl|co\.kr|ph)$/i,
    cookieUrl: 'https://www.pinterest.com/',
  },
  // Discord (1.2): the web app. It keeps no sign-in cookie this extension could look for, so whether it is signed in is
  // read from where its tab ends up (dcState).
  discord: {
    home: 'https://discord.com/channels/@me',
    host: /(^|\.)discord\.com$/i,
    cookieUrl: 'https://discord.com/',
  },
  // Content Rewards: where post links are submitted to the campaigns the user joined (0.10).
  rewards: {
    home: 'https://contentrewards.com/c/home',
    host: /(^|\.)contentrewards\.com$/i,
    cookieUrl: 'https://contentrewards.com/',
  },
  // Reddit (1.3): read only, so the app can read real stories (AITA, tifu...) to retell. Nothing is clicked or typed there.
  reddit: {
    home: 'https://www.reddit.com/',
    host: /(^|\.)reddit\.com$/i,
    cookieUrl: 'https://www.reddit.com/',
  },
};
const DOMAIN = { instagram: 'instagram.com', youtube: 'youtube.com', x: 'x.com', tiktok: 'tiktok.com', facebook: 'facebook.com', threads: 'threads.com', pinterest: 'pinterest.com', discord: 'discord.com', rewards: 'contentrewards.com', reddit: 'reddit.com' };
/** Everything the app may ask Chrome's debugger to do; nothing else is passed on. */
const CDP_ALLOWED = new Set([
  'Input.dispatchMouseEvent',
  'Input.dispatchKeyEvent',
  'Input.insertText',
  'Page.captureScreenshot',
  'Page.getFrameTree',
  'Page.createIsolatedWorld',
  'Runtime.evaluate',
  'DOM.getDocument',
  'DOM.querySelectorAll',
  'DOM.setFileInputFiles',
]);
/** Let go of a tab (and Chrome's "started debugging" bar) after this long without a command. */
const IDLE_DETACH_MS = 90000;
/** After the user presses Cancel on that bar, or Pause in the popup, nothing runs for this long. */
const USER_STOP_MS = 5 * 60000;

let port = null;
let hubUp = false;
let hostError = '';
/** The tab the app drives, per site. */
const tabIds = { instagram: null, youtube: null, x: null, tiktok: null, facebook: null, threads: null, pinterest: null, discord: null, rewards: null, reddit: null };
let tabsLoaded = false;
const attached = new Set();
const idleTimers = new Map();
let stoppedAt = 0;
let stateTimer = null;
/** Marketo's mute (the app's sound button): applies to the tabs Marketo drives, never the user's own. */
let muted = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};
const siteOf = (name) => {
  const s = Object.prototype.hasOwnProperty.call(SITES, name || 'instagram') ? name || 'instagram' : null;
  if (!s) throw new Error(`Unknown site ${name}`);
  return s;
};
const onSite = (site, url) => /^https:\/\//i.test(url || '') && SITES[site].host.test(hostOf(url));
/** Without the "tabs" permission Chrome only tells us the URL of tabs on our sites: anything else reads as ''. */
const urlOf = (t) => (t && (t.url || t.pendingUrl)) || '';
const siteOfTab = (id) => Object.keys(tabIds).find((k) => tabIds[k] === id) || null;

function post(msg) {
  try {
    if (port && hubUp) port.postMessage(msg);
  } catch {
    /* the app went away */
  }
}

function badge() {
  chrome.action.setBadgeBackgroundColor({ color: hubUp ? '#22c55e' : '#6b7280' }).catch(() => {});
  chrome.action.setBadgeText({ text: hubUp ? 'on' : '' }).catch(() => {});
}

// ── Sign-in state (cookie names only; no cookie value ever leaves Chrome except the numeric user ids of Instagram and X) ──
async function igState() {
  try {
    const url = SITES.instagram.cookieUrl;
    const [sid, uid] = await Promise.all([chrome.cookies.get({ url, name: 'sessionid' }), chrome.cookies.get({ url, name: 'ds_user_id' })]);
    const loggedIn = !!(sid && sid.value);
    return { loggedIn, userId: loggedIn && uid ? uid.value : undefined };
  } catch {
    return { loggedIn: false };
  }
}

const YT_COOKIES = ['SID', '__Secure-3PSID', 'LOGIN_INFO'];
async function ytState() {
  try {
    const url = SITES.youtube.cookieUrl;
    const found = await Promise.all(YT_COOKIES.map((name) => chrome.cookies.get({ url, name })));
    return { ytLoggedIn: found.some((c) => c && c.value) };
  } catch {
    return { ytLoggedIn: false };
  }
}

// X: signed in = an auth_token cookie; its numeric user id is in twid ("u=123…").
async function xState() {
  try {
    const url = SITES.x.cookieUrl;
    const [auth, twid] = await Promise.all([chrome.cookies.get({ url, name: 'auth_token' }), chrome.cookies.get({ url, name: 'twid' })]);
    const xLoggedIn = !!(auth && auth.value);
    const m = twid && /u(?:%3D|=)(\d+)/.exec(twid.value);
    return { xLoggedIn, xUserId: xLoggedIn && m ? m[1] : undefined };
  } catch {
    return { xLoggedIn: false };
  }
}

// TikTok: signed in = a sessionid cookie; multi_sids starts with the numeric user id ("123…:session").
async function ttState() {
  try {
    const url = SITES.tiktok.cookieUrl;
    const [sid, multi] = await Promise.all([chrome.cookies.get({ url, name: 'sessionid' }), chrome.cookies.get({ url, name: 'multi_sids' })]);
    const ttLoggedIn = !!(sid && sid.value);
    const m = multi && /^(\d+)(?:%3A|:)/.exec(multi.value);
    return { ttLoggedIn, ttUserId: ttLoggedIn && m ? m[1] : undefined };
  } catch {
    return { ttLoggedIn: false };
  }
}

// Facebook (xs; c_user is the user id), Threads (sessionid; ds_user_id, on threads.com or threads.net), Pinterest (_auth=1).
async function netsState() {
  const get = (url, name) => chrome.cookies.get({ url, name }).catch(() => null);
  const id = (c) => (c && /^\d+$/.test(c.value) ? c.value : undefined);
  const [xs, cUser, thSid, thSidOld, thUid, pinAuth, pinAll] = await Promise.all([
    get('https://www.facebook.com/', 'xs'),
    get('https://www.facebook.com/', 'c_user'),
    get('https://www.threads.com/', 'sessionid'),
    get('https://www.threads.net/', 'sessionid'),
    get('https://www.threads.com/', 'ds_user_id'),
    get('https://www.pinterest.com/', '_auth'),
    // Signed in on a country domain only (pinterest.es, pinterest.jp…).
    chrome.cookies.getAll({ name: '_auth' }).catch(() => []),
  ]);
  const fb = !!(xs && xs.value);
  const th = !!((thSid && thSid.value) || (thSidOld && thSidOld.value));
  const pin = !!(pinAuth && pinAuth.value === '1') || (pinAll || []).some((c) => c && c.value === '1' && SITES.pinterest.host.test(String(c.domain || '').replace(/^\./, '')));
  return {
    nets: {
      facebook: { loggedIn: fb, userId: fb ? id(cUser) : undefined },
      threads: { loggedIn: th, userId: th ? id(thUid) : undefined },
      pinterest: { loggedIn: pin },
    },
  };
}

// Discord keeps its sign-in out of cookies (and out of reach of pages), and it is never looked for. What is known is
// where Discord itself sent our tab: /login or /register = signed out, /channels/... = signed in. The last answer is
// kept, so the app knows it while no Discord tab is open.
const DC_KEY = 'dcSignedIn';
const dcFromUrl = (url) => {
  let p = '';
  try {
    const u = new URL(url);
    if (!SITES.discord.host.test(u.hostname)) return null;
    p = u.pathname;
  } catch {
    return null;
  }
  if (/^\/(login|register)(\/|$)/i.test(p)) return false;
  if (/^\/channels\//i.test(p)) return true;
  return null;
};
async function dcNote(url) {
  const now = dcFromUrl(url);
  if (now === null) return false;
  const was = (await chrome.storage.local.get(DC_KEY).catch(() => ({})))[DC_KEY];
  if (was === now) return false;
  await chrome.storage.local.set({ [DC_KEY]: now }).catch(() => {});
  return true;
}
async function dcState() {
  try {
    return { loggedIn: (await chrome.storage.local.get(DC_KEY))[DC_KEY] === true };
  } catch {
    return { loggedIn: false };
  }
}

const state = async () => {
  const nets = await netsState();
  return { ...(await igState()), ...(await ytState()), ...(await xState()), ...(await ttState()), nets: { ...nets.nets, discord: await dcState() } };
};

// ── Which Chrome profile this is ───────────────────────────────────────────
// A random id made once per Chrome profile and kept in that profile's own
// extension storage. The app on this computer finds it in that profile's folder
// and so knows which Chrome profile this connection is (its Setup page lets the
// user pick which one an account runs in). The id itself says nothing about
// the person: no name, no email, no Chrome account.
async function profileKey() {
  const s = await chrome.storage.local.get('profileKey');
  if (typeof s.profileKey === 'string' && /^[a-f0-9]{32}$/.test(s.profileKey)) return s.profileKey;
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await chrome.storage.local.set({ profileKey: key });
  return key;
}

// ── The tabs ───────────────────────────────────────────────────────────────
// Kept in session storage (gone when Chrome closes, so a tab id of an old Chrome session is never taken for ours).
// Chrome also empties it when this extension reloads (after a Marketo update), so since 1.1.2 a copy with each tab's
// window is kept in local storage too: after a reload the tabs are found again, each only if it is still in the same
// window and on its own site. A Chrome start clears that copy.
const LOCAL_TABS = 'tabsKept';
/** The window each of our tabs was in when last seen (for finding them again after a reload). */
const tabWins = {};

let loading = null;
function loadTabs() {
  if (tabsLoaded) return Promise.resolve();
  if (!loading) loading = loadTabsNow().finally(() => (loading = null));
  return loading;
}

async function loadTabsNow() {
  let found = false;
  try {
    const s = await chrome.storage.session.get(['tabs', 'tabId']);
    if (s.tabs && typeof s.tabs === 'object') {
      for (const k of Object.keys(tabIds)) tabIds[k] = typeof s.tabs[k] === 'number' ? s.tabs[k] : null;
      found = true;
    } else if (typeof s.tabId === 'number') {
      tabIds.instagram = s.tabId; // from version 0.1
      found = true;
    }
  } catch {
    /* no session storage: start without tabs */
  }
  if (found) {
    for (const k of Object.keys(tabIds)) {
      if (tabIds[k] == null) continue;
      const t = await chrome.tabs.get(tabIds[k]).catch(() => null);
      if (t) tabWins[k] = t.windowId;
    }
  } else {
    try {
      const kept = (await chrome.storage.local.get(LOCAL_TABS))[LOCAL_TABS];
      if (kept && typeof kept === 'object') {
        for (const k of Object.keys(tabIds)) {
          const e = kept[k];
          if (!e || typeof e.id !== 'number' || typeof e.win !== 'number') continue;
          const t = await chrome.tabs.get(e.id).catch(() => null);
          if (t && t.windowId === e.win && onSite(k, urlOf(t))) {
            tabIds[k] = t.id;
            tabWins[k] = t.windowId;
          }
        }
        await chrome.storage.session.set({ tabs: { ...tabIds } }).catch(() => {});
      }
    } catch {
      /* nothing kept */
    }
  }
  tabsLoaded = true;
}

async function setTab(site, id, win) {
  await loadTabs();
  const old = tabIds[site];
  tabIds[site] = id;
  if (id == null) delete tabWins[site];
  else if (typeof win === 'number') tabWins[site] = win;
  if (id == null && old != null) attached.delete(old);
  try {
    await chrome.storage.session.set({ tabs: { ...tabIds } });
  } catch {
    /* best effort */
  }
  try {
    const kept = {};
    for (const k of Object.keys(tabIds)) if (tabIds[k] != null && typeof tabWins[k] === 'number') kept[k] = { id: tabIds[k], win: tabWins[k] };
    await chrome.storage.local.set({ [LOCAL_TABS]: kept });
  } catch {
    /* best effort */
  }
}

// A new Chrome session: its tab ids start over, so the kept copy means nothing any more.
chrome.runtime.onStartup.addListener(() => void chrome.storage.local.remove(LOCAL_TABS).catch(() => {}));

async function getTab(site) {
  await loadTabs();
  const id = tabIds[site];
  if (id == null) return null;
  try {
    return await chrome.tabs.get(id);
  } catch {
    await setTab(site, null);
    return null;
  }
}

async function waitLoaded(id, ms) {
  const until = Date.now() + ms;
  await sleep(250);
  while (Date.now() < until) {
    let t;
    try {
      t = await chrome.tabs.get(id);
    } catch {
      return;
    }
    if (t.status === 'complete') return;
    await sleep(150);
  }
}

async function info(site) {
  const t = await getTab(site);
  if (!t) return { open: false, url: '' };
  let minimized = false;
  try {
    minimized = (await chrome.windows.get(t.windowId)).state === 'minimized';
  } catch {
    /* the window is closing */
  }
  return { open: true, url: urlOf(t), minimized, attached: attached.has(t.id) };
}

/**
 * Before a command acts on one of our tabs: it is the one showing. A minimized window does not draw (clicks are
 * dropped, videos pause, screenshots never come), so it is restored. Behind another of our tabs, ours comes to the
 * front. Behind one of the user's own tabs (they opened one in our window, or dragged ours into theirs), ours moves
 * into a window of its own instead, so their tab is left as it is.
 */
async function showing(t) {
  let w = null;
  try {
    w = await chrome.windows.get(t.windowId);
  } catch {
    return t;
  }
  if (!t.active) {
    try {
      const [shown] = await chrome.tabs.query({ windowId: t.windowId, active: true });
      if (!shown || siteOfTab(shown.id)) await chrome.tabs.update(t.id, { active: true });
      else {
        const win = await chrome.windows.create({ tabId: t.id, type: 'normal', focused: false, width: 1320, height: 920 });
        const site = siteOfTab(t.id);
        if (site && win) await setTab(site, t.id, win.id);
        return (await chrome.tabs.get(t.id).catch(() => null)) || t;
      }
    } catch {
      /* the window is closing */
    }
  }
  if (w && w.state === 'minimized') await chrome.windows.update(t.windowId, { state: 'normal' }).catch(() => {});
  return t;
}

// ── Debugger ───────────────────────────────────────────────────────────────
function touchIdle(id) {
  if (idleTimers.has(id)) clearTimeout(idleTimers.get(id));
  idleTimers.set(
    id,
    setTimeout(() => void detach(id), IDLE_DETACH_MS),
  );
}

async function attach(id) {
  if (attached.has(id)) return;
  try {
    await chrome.debugger.attach({ tabId: id }, '1.3');
  } catch (e) {
    const m = String((e && e.message) || e);
    // Our own session survives a restart of this worker.
    if (!/already attached/i.test(m)) throw new Error(`ATTACH_FAILED: ${m}`);
  }
  attached.add(id);
  // Dialog events (see the onEvent listener below).
  try {
    await chrome.debugger.sendCommand({ tabId: id }, 'Page.enable');
  } catch {
    /* no dialog handling on this tab */
  }
  // The tab is usually behind other windows while an AI works. Chrome treats a covered page as hidden: it stops
  // drawing it, pauses its videos and drops clicks sent to it. This keeps the page acting as visible and focused.
  try {
    await chrome.debugger.sendCommand({ tabId: id }, 'Emulation.setFocusEmulationEnabled', { enabled: true });
  } catch {
    /* older Chrome: the window then has to stay visible */
  }
}

async function detach(id) {
  if (idleTimers.has(id)) clearTimeout(idleTimers.get(id));
  idleTimers.delete(id);
  if (id == null || !attached.has(id)) return;
  await chooserOff(id);
  attached.delete(id);
  try {
    await chrome.debugger.detach({ tabId: id });
  } catch {
    /* already gone */
  }
}

const detachAll = () => Promise.all([...attached].map((id) => detach(id)));

// ── File choosers ──────────────────────────────────────────────────────────
// Some uploaders (Meta Business Suite's "Add Video") have no file input in the page: pressing the button makes one
// and opens Chrome's file dialog. While a tab is in this map that dialog is held back and the chooser's input is
// kept instead, so the app can give it the file.
/** tab id → { opened, node (the input's backend node id, if the chooser has one), timer }. */
const choosers = new Map();
/** The page gets this long to open its chooser after the app pressed the button. */
const CHOOSER_WAIT_MS = 8000;

async function chooserOff(id) {
  const c = choosers.get(id);
  if (!c) return;
  clearTimeout(c.timer);
  choosers.delete(id);
  if (!attached.has(id)) return;
  await chrome.debugger.sendCommand({ tabId: id }, 'Page.setInterceptFileChooserDialog', { enabled: false }).catch(() => {});
}

const stopped = () => Date.now() - stoppedAt < USER_STOP_MS;

// ── Commands from the app (each names its site; the default is Instagram) ──
async function applyMute() {
  await loadTabs();
  for (const id of Object.values(tabIds)) if (id != null) await chrome.tabs.update(id, { muted }).catch(() => {});
}

/** The open command running for each site (one at a time per site). */
const openLocks = {};
/** When this worker last pointed each site's tab at a page (a redirect away right after is the site's, not the user's). */
const navAt = {};

async function openNow({ url, focus, site: name, width, height, oneWindow }) {
  const site = siteOf(name);
  const home = SITES[site].home;
  if (url && !onSite(site, url)) throw new Error(`Only ${DOMAIN[site]} pages open here.`);
  let t = await getTab(site);
  // Our tab is somewhere else now and no AI session holds it: the user took it over for their own browsing (1.1.2).
  // It is theirs from here on; ours opens fresh, and their page is never navigated away.
  if (t && !onSite(site, urlOf(t)) && !attached.has(t.id) && Date.now() - (navAt[site] || 0) > 120000) {
    await setTab(site, null);
    t = null;
  }
  if (!t && oneWindow) {
    // A tab in the window one of our other tabs is in (the user's own windows are never used).
    for (const other of Object.keys(tabIds)) {
      if (other === site) continue;
      const o = await getTab(other);
      if (!o) continue;
      try {
        t = await chrome.tabs.create({ windowId: o.windowId, url: url || home, active: true });
      } catch {
        t = null;
      }
      if (t) break;
    }
    if (t) {
      navAt[site] = Date.now();
      await setTab(site, t.id, t.windowId);
      if (muted) await chrome.tabs.update(t.id, { muted: true }).catch(() => {});
      // That window may be minimized, and a minimized window does not draw: nothing in it loads or plays.
      const w = await chrome.windows.get(t.windowId).catch(() => null);
      if (w && w.state === 'minimized') await chrome.windows.update(t.windowId, { state: 'normal' }).catch(() => {});
      if (focus) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
      await waitLoaded(t.id, 20000);
      return info(site);
    }
  }
  if (!t) {
    const w = Math.round(Number(width)) >= 800 && Math.round(Number(width)) <= 3840 ? Math.round(Number(width)) : 1320;
    const h = Math.round(Number(height)) >= 600 && Math.round(Number(height)) <= 2160 ? Math.round(Number(height)) : 920;
    const win = await chrome.windows.create({ url: url || home, type: 'normal', focused: !!focus, width: w, height: h });
    t = win.tabs && win.tabs[0];
    if (!t) throw new Error('Chrome did not open a window.');
    navAt[site] = Date.now();
    await setTab(site, t.id, win.id);
    if (muted) await chrome.tabs.update(t.id, { muted: true }).catch(() => {});
    await waitLoaded(t.id, 20000);
  } else {
    if (url || !onSite(site, urlOf(t))) {
      navAt[site] = Date.now();
      await chrome.tabs.update(t.id, { url: url || home });
      await waitLoaded(t.id, 20000);
    }
    if (!t.active) await chrome.tabs.update(t.id, { active: true });
    const w = await chrome.windows.get(t.windowId);
    // A minimized window does not draw, so nothing in it loads or plays.
    if (w.state === 'minimized') await chrome.windows.update(t.windowId, { state: 'normal' });
    if (focus) await chrome.windows.update(t.windowId, { focused: true });
  }
  return info(site);
}

const COMMANDS = {
  state: () => state(),

  /** Since 1.0: the hub was updated and ships a newer copy of this extension. Reload from disk to pick it up
   *  (the same as the Reload button in chrome://extensions). The reply goes out first. */
  reload() {
    setTimeout(() => chrome.runtime.reload(), 300);
    return { reloading: chrome.runtime.getManifest().version };
  },

  /** Mute or unmute the tabs Marketo drives (the app's sound button). */
  async mute({ muted: m }) {
    muted = !!m;
    await applyMute();
    return { muted };
  },
  info: ({ site }) => info(siteOf(site)),

  /**
   * Open the site's tab (its own window the first time), or point it at another page of that site. Since 1.1 the app
   * may say how big a new window is, and (oneWindow) to open the tab in the window of one of our other tabs.
   */
  open(args) {
    // One open per site at a time (1.1.2): two at once both saw no tab and each made a window, and one was then lost.
    const site = siteOf(args && args.site);
    const prev = openLocks[site] || Promise.resolve();
    const run = prev.then(() => openNow(args), () => openNow(args));
    openLocks[site] = run.catch(() => {});
    return run;
  },

  async show({ site }) {
    const t = await getTab(siteOf(site));
    if (!t) throw new Error('NO_TAB');
    await chrome.tabs.update(t.id, { active: true });
    await chrome.windows.update(t.windowId, { focused: true });
    return info(siteOf(site));
  },

  async back({ site }) {
    const t = await getTab(siteOf(site));
    if (!t) throw new Error('NO_TAB');
    await chrome.tabs.goBack(t.id);
    return true;
  },

  async cdp({ method, params, site: name }) {
    const site = siteOf(name);
    if (!CDP_ALLOWED.has(method)) throw new Error(`NOT_ALLOWED: ${method}`);
    if (stopped()) throw new Error('STOPPED_BY_USER');
    const t = await getTab(site);
    if (!t) throw new Error('NO_TAB');
    if (!onSite(site, urlOf(t))) throw new Error(`NOT_${site.toUpperCase()}`);
    // The tab being driven must be the one showing, in a window that is not minimized (a hidden page pauses its
    // videos and drops clicks). The user's own tabs are never switched away from (see showing).
    await showing(t);
    await attach(t.id);
    touchIdle(t.id);
    try {
      return await chrome.debugger.sendCommand({ tabId: t.id }, method, params || {});
    } catch (e) {
      const m = String((e && e.message) || e);
      if (/not attached/i.test(m)) {
        attached.delete(t.id);
        throw new Error(`ATTACH_FAILED: ${m}`);
      }
      throw e;
    }
  },

  /**
   * Give a file to an upload button that only makes its file input when pressed. "arm" holds back Chrome's file
   * dialog on the tab; the app then presses the button with a real click; "set" hands the chooser that opened the
   * files (attached: false when none opened); "off" lets go without a file.
   */
  async chooser({ site: name, op, files }) {
    const site = siteOf(name);
    if (stopped()) throw new Error('STOPPED_BY_USER');
    const t = await getTab(site);
    if (!t) throw new Error('NO_TAB');
    if (op === 'off') {
      await chooserOff(t.id);
      return { attached: false };
    }
    if (!onSite(site, urlOf(t))) throw new Error(`NOT_${site.toUpperCase()}`);
    await showing(t);
    await attach(t.id);
    touchIdle(t.id);
    if (op === 'arm') {
      await chooserOff(t.id);
      await chrome.debugger.sendCommand({ tabId: t.id }, 'Page.setInterceptFileChooserDialog', { enabled: true });
      // Never leave the tab's own file dialog switched off: let go if the app does not come back.
      choosers.set(t.id, { opened: false, node: null, timer: setTimeout(() => void chooserOff(t.id), CHOOSER_WAIT_MS + 20000) });
      return { armed: true };
    }
    if (op !== 'set' || !Array.isArray(files) || !files.length || files.some((f) => typeof f !== 'string')) throw new Error('NOT_ALLOWED: chooser');
    try {
      const until = Date.now() + CHOOSER_WAIT_MS;
      let c = choosers.get(t.id);
      while (c && !c.opened && Date.now() < until) {
        await sleep(150);
        c = choosers.get(t.id);
      }
      if (!c || !c.opened || c.node == null) return { attached: false };
      await chrome.debugger.sendCommand({ tabId: t.id }, 'DOM.setFileInputFiles', { files, backendNodeId: c.node });
      return { attached: true };
    } finally {
      await chooserOff(t.id);
    }
  },

  /** Stop controlling the tabs without closing them. */
  async release() {
    await detachAll();
    return true;
  },

  /** Since 1.1: stop controlling one site's tab (the AI moved on to another platform); it stays open. */
  async detachSite({ site: name }) {
    const t = await getTab(siteOf(name));
    if (t) await detach(t.id);
    return true;
  },

  async close({ site: name }) {
    const site = siteOf(name);
    const t = await getTab(site);
    if (t) {
      await detach(t.id);
      await chrome.tabs.remove(t.id).catch(() => {});
    }
    await setTab(site, null);
    return true;
  },

  /**
   * The Marketo profile's proxy for this whole Chrome profile ({on:false} takes ours away). It stays set while
   * Marketo is closed and after Chrome restarts, so pages never load from this computer's own IP in between.
   */
  async proxy(args) {
    if (!args || !args.on) {
      const cur = await chrome.proxy.settings.get({ incognito: false });
      if (cur.levelOfControl === 'controlled_by_this_extension') await chrome.proxy.settings.clear({ scope: 'regular' });
      await chrome.storage.local.remove('proxyAuth');
      await chrome.privacy.network.webRTCIPHandlingPolicy.clear({ scope: 'regular' }).catch(() => {});
      return { on: false, control: cur.levelOfControl };
    }
    const scheme = ['http', 'https', 'socks5'].includes(args.scheme) ? args.scheme : 'http';
    const host = String(args.host || '');
    const port = Number(args.port);
    if (!/^[A-Za-z0-9.-]{1,253}$/.test(host) || !(port >= 1 && port <= 65535)) throw new Error('NOT_ALLOWED: proxy');
    const cur = await chrome.proxy.settings.get({ incognito: false });
    if (cur.levelOfControl === 'controlled_by_other_extensions' || cur.levelOfControl === 'not_controllable') return { on: false, control: cur.levelOfControl };
    if (args.username) await chrome.storage.local.set({ proxyAuth: { host: host.toLowerCase(), username: String(args.username), password: String(args.password || '') } });
    else await chrome.storage.local.remove('proxyAuth');
    await chrome.proxy.settings.set({ value: { mode: 'fixed_servers', rules: { singleProxy: { scheme, host, port }, bypassList: [] } }, scope: 'regular' });
    // WebRTC would otherwise reach out around the proxy and show the real IP to the page.
    await chrome.privacy.network.webRTCIPHandlingPolicy.set({ value: 'disable_non_proxied_udp', scope: 'regular' }).catch(() => {});
    const after = await chrome.proxy.settings.get({ incognito: false });
    await chrome.storage.session.remove('proxyWarm').catch(() => {});
    void warmProxy();
    return { on: true, control: after.levelOfControl };
  },

  /** The exit IP this Chrome profile shows to sites (through its proxy, if any). */
  async ipcheck() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch('https://ipinfo.io/json', { cache: 'no-store', credentials: 'omit', signal: ctl.signal });
      if (r.status === 407) throw new Error('the proxy refused the user name and password');
      if (!r.ok) throw new Error(`the check answered ${r.status}`);
      const j = await r.json();
      return { ip: String(j.ip || ''), country: j.country ? String(j.country) : undefined, city: j.city ? String(j.city) : undefined };
    } catch (e) {
      const m = String((e && e.message) || e);
      throw new Error(e && e.name === 'AbortError' ? 'the proxy did not answer in 20s' : /failed to fetch/i.test(m) ? 'nothing came back through the proxy (check its host, port, user name and password)' : m);
    } finally {
      clearTimeout(timer);
    }
  },
};

// Chrome asks this extension for the proxy's password only for its own sites. One request through the proxy to a
// site it may use signs Chrome in, and Chrome then reuses that sign-in for every other site in this Chrome profile
// (so the user never gets Chrome's own password box). Done once per Chrome start, and whenever the proxy changes.
async function warmProxy() {
  try {
    const { proxyAuth } = await chrome.storage.local.get('proxyAuth');
    if (!proxyAuth) return;
    const { proxyWarm } = await chrome.storage.session.get('proxyWarm');
    if (proxyWarm) return;
    const cur = await chrome.proxy.settings.get({ incognito: false });
    if (cur.levelOfControl !== 'controlled_by_this_extension') return;
    await COMMANDS.ipcheck();
    await chrome.storage.session.set({ proxyWarm: Date.now() });
  } catch {
    /* the proxy is down: tried again the next time this worker starts */
  }
}
chrome.runtime.onStartup.addListener(() => void warmProxy());
void warmProxy();

// The proxy's sign-in, from what the app gave us (registered at the top level so Chrome finds it after a restart).
// A wrong password is tried twice, then Chrome is left to fail rather than ask forever.
const authTries = new Map();
chrome.webRequest.onAuthRequired.addListener(
  (details, callback) => {
    if (!details.isProxy) return callback({});
    chrome.storage.local.get('proxyAuth').then(({ proxyAuth }) => {
      const n = (authTries.get(details.requestId) || 0) + 1;
      authTries.set(details.requestId, n);
      setTimeout(() => authTries.delete(details.requestId), 60000);
      if (!proxyAuth || n > 2 || (details.challenger && details.challenger.host && details.challenger.host.toLowerCase() !== proxyAuth.host)) return callback({ cancel: n > 2 });
      callback({ authCredentials: { username: proxyAuth.username, password: proxyAuth.password } });
    }, () => callback({}));
  },
  { urls: ['<all_urls>'] },
  ['asyncBlocking'],
);

async function hello() {
  // `tab` is the Instagram tab (what version 0.1 sent); `tabs` has every site.
  const tabs = {};
  for (const k of Object.keys(SITES)) tabs[k] = await info(k);
  const key = await profileKey().catch(() => undefined);
  post({ ev: 'hello', version: chrome.runtime.getManifest().version, key, sites: Object.keys(SITES), ...(await state()), tab: tabs.instagram, tabs, stopped: stopped() });
}

async function onHostMessage(m) {
  if (!m || typeof m !== 'object') return;
  if (m.host === 'up') {
    hubUp = true;
    hostError = '';
    badge();
    await hello();
    return;
  }
  if (m.host === 'down') {
    hubUp = false;
    badge();
    await detachAll();
    return;
  }
  if (typeof m.id !== 'number' || typeof m.cmd !== 'string') return;
  const fn = Object.prototype.hasOwnProperty.call(COMMANDS, m.cmd) ? COMMANDS[m.cmd] : null;
  try {
    if (!fn) throw new Error(`Unknown command ${m.cmd}`);
    post({ id: m.id, ok: true, result: await fn(m.args || {}) });
  } catch (e) {
    post({ id: m.id, ok: false, error: String((e && e.message) || e) });
  }
}

// ── Connection to the app ──────────────────────────────────────────────────
function connect() {
  if (port) return;
  let p;
  try {
    p = chrome.runtime.connectNative(HOST);
  } catch (e) {
    hostError = String((e && e.message) || e);
    return;
  }
  port = p;
  p.onMessage.addListener((m) => void onHostMessage(m));
  p.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError;
    if (port !== p) return;
    hostError = err && err.message ? err.message : 'The Krypt Marketo helper stopped.';
    port = null;
    hubUp = false;
    badge();
    void detachAll();
  });
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'reconnect') connect();
});
function boot() {
  chrome.alarms.create('reconnect', { periodInMinutes: 1 });
  badge();
  connect();
}
chrome.runtime.onInstalled.addListener(boot);
chrome.runtime.onStartup.addListener(boot);
boot();

// ── What the tabs do on their own ──────────────────────────────────────────
chrome.tabs.onRemoved.addListener((id) => {
  const site = siteOfTab(id);
  if (!site) return;
  attached.delete(id);
  void setTab(site, null);
  post({ ev: 'tab', site, open: false, url: '' });
});

// One of our tabs moved to another window (dragged, or moved out by showing): kept with its new window.
chrome.tabs.onAttached.addListener((id, info) => {
  const site = siteOfTab(id);
  if (site && info && typeof info.newWindowId === 'number') void setTab(site, id, info.newWindowId);
});

chrome.tabs.onUpdated.addListener((id, change, tab) => {
  const site = siteOfTab(id);
  if (!site) return;
  if (change.url === undefined && change.status === undefined) return;
  const url = urlOf(tab);
  post({ ev: 'tab', site, open: true, url });
  // Discord: where the tab ended up says whether it is signed in (see dcState).
  if (site === 'discord') void dcNote(url).then((changed) => changed && state().then((s) => post({ ev: 'state', ...s })));
  // While an AI session holds the tab it stays on its site: a link that leaves is undone.
  if (attached.has(id) && change.status === 'loading' && !onSite(site, url)) {
    void state().then((s) => {
      // Signing in may pass through other Meta / Google / Apple pages.
      // Content Rewards: signing in there is the user's, done while no AI session holds the tab.
      const signedIn = site === 'rewards' || site === 'reddit' ? true : site === 'youtube' ? s.ytLoggedIn : site === 'x' ? s.xLoggedIn : site === 'tiktok' ? s.ttLoggedIn : s.nets[site] ? s.nets[site].loggedIn : s.loggedIn;
      if (!signedIn) return;
      post({ ev: 'blocked', site, url: url || `a page outside ${DOMAIN[site]}` });
      chrome.tabs.goBack(id).catch(() => chrome.tabs.update(id, { url: SITES[site].home }).catch(() => {}));
    });
  }
});

chrome.tabs.onCreated.addListener((tab) => {
  const site = tab.openerTabId == null ? null : siteOfTab(tab.openerTabId);
  if (!site || !attached.has(tab.openerTabId) || tab.id == null) return;
  // A link that wanted a new tab during an AI session: pages of the same site open in the same tab, anything else does not open.
  const url = urlOf(tab);
  chrome.tabs.remove(tab.id).catch(() => {});
  if (onSite(site, url)) chrome.tabs.update(tab.openerTabId, { url }).catch(() => {});
  else post({ ev: 'blocked', site, url: url || 'a link outside the site' });
});

// A "Leave site?" box (a draft the page wants to keep) or an alert freezes every debugger command until someone
// answers it. Leaving is what the AI asked for; any other alert, confirm or prompt is dismissed.
chrome.debugger.onEvent.addListener((source, method, params) => {
  if (source.tabId == null || !attached.has(source.tabId)) return;
  // The page opened its file chooser while the app was waiting for it (see the chooser command).
  if (method === 'Page.fileChooserOpened') {
    const c = choosers.get(source.tabId);
    if (c) {
      c.opened = true;
      c.node = params && typeof params.backendNodeId === 'number' ? params.backendNodeId : null;
    }
    return;
  }
  if (method !== 'Page.javascriptDialogOpening') return;
  chrome.debugger.sendCommand({ tabId: source.tabId }, 'Page.handleJavaScriptDialog', { accept: !!params && params.type === 'beforeunload' }).catch(() => {});
});

chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId == null || !attached.has(source.tabId)) return;
  attached.delete(source.tabId);
  if (reason === 'canceled_by_user') {
    stoppedAt = Date.now();
    void detachAll();
    post({ ev: 'stopped', on: true });
  }
});

chrome.cookies.onChanged.addListener((c) => {
  const k = c.cookie;
  if (!k) return;
  const ig = /instagram\.com$/i.test(k.domain) && (k.name === 'sessionid' || k.name === 'ds_user_id');
  const yt = /youtube\.com$/i.test(k.domain) && YT_COOKIES.includes(k.name);
  const x = /(^|\.)x\.com$/i.test(k.domain) && (k.name === 'auth_token' || k.name === 'twid');
  const tt = /(^|\.)tiktok\.com$/i.test(k.domain) && (k.name === 'sessionid' || k.name === 'multi_sids');
  const fb = /(^|\.)facebook\.com$/i.test(k.domain) && (k.name === 'xs' || k.name === 'c_user');
  const th = /(^|\.)threads\.(com|net)$/i.test(k.domain) && (k.name === 'sessionid' || k.name === 'ds_user_id');
  const pin = /(^|\.)pinterest\./i.test(k.domain) && k.name === '_auth';
  if (!ig && !yt && !x && !tt && !fb && !th && !pin) return;
  if (stateTimer) clearTimeout(stateTimer);
  stateTimer = setTimeout(() => void state().then((s) => post({ ev: 'state', ...s })), 600);
});

// ── Popup ──────────────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  void (async () => {
    if (msg && msg.type === 'prefer') post({ ev: 'prefer' });
    if (msg && msg.type === 'pause') {
      stoppedAt = Date.now();
      await detachAll();
      post({ ev: 'stopped', on: true });
    }
    if (msg && msg.type === 'resume') {
      stoppedAt = 0;
      post({ ev: 'stopped', on: false });
    }
    if (msg && msg.type === 'connect') connect();
    reply({ hubUp, hostError, stopped: stopped(), attached: attached.size > 0, ...(await state()), tab: await info('instagram') });
  })();
  return true;
});
