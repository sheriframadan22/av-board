// A Ventures Holding — Team Board
// Plain JavaScript, no build step. Talks to Supabase (auth, database, storage, realtime).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const CFG = window.AV_CONFIG || {};
const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

// ------------------------------------------------------------------ state
const S = {
  me: null, members: new Map(), workspaces: [], teams: [], projects: [], ws: localStorage.getItem('ws') || 'av',
  unread: 0, collapsedTeams: new Set(JSON.parse(localStorage.getItem('collapsedTeams') || '[]')),
  filter: localStorage.getItem('filter') || 'all', assigneeFilter: '', sidebarOpen: false,
};
const BRANDS = {
  av:    { name: 'A Ventures Holding', light: 'av-black.png',    dark: 'av-white.png' },
  brain: { name: 'Brain',              light: 'brain-black.png', dark: 'brain-white.png' },
  leil:  { name: 'Leil',               light: 'leil-black.png',  dark: 'leil-white.png' },
};
const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const URGENCIES = ['Urgent', 'Not Urgent'];
const PROJECT_COLORS = ['#dbb55e', '#0c3761', '#e8615a', '#ef8a3c', '#f1a33c', '#9bc34a', '#4caf7d', '#3fb6c7', '#4b8de0', '#8d6fd1', '#e57aa8', '#8a94a6'];

// ------------------------------------------------------------------ tiny DOM helper (never uses innerHTML with data)
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const $ = (sel, root = document) => root.querySelector(sel);
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L21 7.5l-1.4-1.4z"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M12 3 2 11h3v9h6v-6h2v6h6v-9h3z"/></svg>',
  tasks: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.5-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4z"/></svg>',
  inbox: '<svg viewBox="0 0 24 24"><path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 12h-4a3 3 0 0 1-6 0H5V5h14z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>',
  clip: '<svg viewBox="0 0 24 24"><path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6z"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><path d="M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
  comment: '<svg viewBox="0 0 24 24"><path d="M21 6h-2v9H6v2a1 1 0 0 0 1 1h11l4 4V7a1 1 0 0 0-1-1zm-4 6V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v14l4-4h10a1 1 0 0 0 1-1z"/></svg>',
  sub: '<svg viewBox="0 0 24 24"><path d="M19 15l-6 6-1.4-1.4 3.6-3.6H4V4h2v10h9.2l-3.6-3.6L13 9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zM9 6a3 3 0 0 1 6 0v2H9z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zm-1.5 14.5-3.5-3.5 1.4-1.4 2.1 2.1 5.1-5.1 1.4 1.4z"/></svg>',
};
function icon(name, cls = 'ic') { const s = h('span', { class: cls }); s.innerHTML = ICON[name]; return s; }

// ------------------------------------------------------------------ formatting
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function addDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDue(iso) {
  if (!iso) return '';
  const t = todayISO();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso === addDays(t, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`;
}
function dueClass(task) {
  if (!task.due_on || task.completed) return 'due';
  const t = todayISO();
  if (task.due_on < t) return 'due overdue';
  if (task.due_on === t || task.due_on === addDays(t, 1)) return 'due soon';
  return 'due';
}
function fmtWhen(ts) {
  const d = new Date(ts), now = new Date(), diff = (now - d) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400 && d.getDate() === now.getDate()) return `today at ${d.toTimeString().slice(0, 5)}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : ''} at ${d.toTimeString().slice(0, 5)}`;
}
function fmtSize(b) { if (!b) return ''; if (b < 1024) return b + ' B'; if (b < 1048576) return (b / 1024).toFixed(0) + ' KB'; return (b / 1048576).toFixed(1) + ' MB'; }
function initials(name = '?') { const p = name.trim().split(/\s+/); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
function hueOf(s = '') { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) % 360; return x; }
function avatar(memberId, size = 24) {
  const m = S.members.get(memberId);
  if (!m) return h('span', { class: 'avatar none', style: { width: size + 'px', height: size + 'px' }, title: 'Unassigned' });
  return h('span', { class: 'avatar', title: m.full_name, style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.42) + 'px', background: `hsl(${hueOf(m.full_name)} 45% 42%)` } }, initials(m.full_name));
}
const memberName = (id) => S.members.get(id)?.full_name || 'Unassigned';
const activeMembers = () => [...S.members.values()].filter((m) => m.active).sort((a, b) => a.full_name.localeCompare(b.full_name));

// ------------------------------------------------------------------ toasts / modal
function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind }, msg);
  document.body.append(t); setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3500);
}
function fail(error, what = 'That did not save') { console.error(error); toast(`${what}: ${error?.message || error}`, 'err'); }
function modal(title, body, actions = []) {
  const close = () => wrap.remove();
  const wrap = h('div', { class: 'modal-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'modal' },
      h('div', { class: 'modal-head' }, h('h3', {}, title), h('button', { class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('close'))),
      h('div', { class: 'modal-body' }, body),
      actions.length ? h('div', { class: 'modal-foot' }, actions.map((a) => h('button', { class: 'btn ' + (a.kind || ''), onclick: () => a.run(close) }, a.label))) : null));
  document.body.append(wrap);
  setTimeout(() => wrap.querySelector('input,textarea,select')?.focus(), 30);
  return close;
}
function confirmBox(title, text, label, kind = 'danger') {
  return new Promise((res) => modal(title, h('p', {}, text), [
    { label: 'Cancel', run: (c) => { c(); res(false); } },
    { label, kind, run: (c) => { c(); res(true); } },
  ]));
}
function promptBox(title, label, initial = '', placeholder = '') {
  return new Promise((res) => {
    const inp = h('input', { class: 'input', value: initial, placeholder });
    const close = modal(title, h('label', { class: 'field' }, h('span', {}, label), inp), [
      { label: 'Cancel', run: (c) => { c(); res(null); } },
      { label: 'Save', kind: 'primary', run: (c) => { c(); res(inp.value.trim()); } },
    ]);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { close(); res(inp.value.trim()); } });
  });
}
function menu(anchor, items) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const r = anchor.getBoundingClientRect();
  const m = h('div', { class: 'menu', style: { top: r.bottom + 4 + 'px', left: Math.min(r.left, innerWidth - 220) + 'px' } },
    items.filter(Boolean).map((it) => h('button', { class: 'menu-item ' + (it.kind || ''), onclick: () => { m.remove(); it.run(); } }, it.label)));
  document.body.append(m);
  setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
}

// ------------------------------------------------------------------ routing
function parseRoute() {
  const raw = location.hash.slice(1) || '/home';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = new URLSearchParams(qs || '');
  return { parts, q, task: q.get('task') };
}
function go(path, keepTask = false) {
  const r = parseRoute();
  const t = keepTask && r.task ? `?task=${r.task}` : '';
  location.hash = path + t;
}
function openTask(id) {
  const r = parseRoute();
  const base = '/' + r.parts.join('/');
  const q = new URLSearchParams(r.q); q.set('task', id);
  location.hash = base + '?' + q.toString();
}
function closeTask() {
  const r = parseRoute(); const q = new URLSearchParams(r.q); q.delete('task');
  const s = q.toString(); location.hash = '/' + r.parts.join('/') + (s ? '?' + s : '');
}

// ------------------------------------------------------------------ data loading
async function loadDirectory() {
  const [mem, ws, teams, projects] = await Promise.all([
    sb.from('members').select('*').order('full_name'),
    sb.from('workspaces').select('*').order('position'),
    sb.from('teams').select('*').order('position'),
    sb.from('projects').select('*').order('position'),
  ]);
  for (const r of [mem, ws, teams, projects]) if (r.error) throw r.error;
  S.members = new Map(mem.data.map((m) => [m.id, m]));
  S.workspaces = ws.data; S.teams = teams.data; S.projects = projects.data;
  if (!S.workspaces.find((w) => w.id === S.ws)) S.ws = S.workspaces[0]?.id || 'av';
}
async function refreshUnread() {
  const { count } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('member_id', S.me.id).eq('read', false);
  S.unread = count || 0;
  const b = $('#unread'); if (b) { b.textContent = S.unread > 99 ? '99+' : S.unread; b.hidden = !S.unread; }
}
const projectsOfWs = (ws) => S.projects.filter((p) => S.teams.find((t) => t.id === p.team_id)?.workspace_id === ws && !p.archived);
const wsOfProject = (p) => S.teams.find((t) => t.id === p?.team_id)?.workspace_id;

// ------------------------------------------------------------------ boot / auth
const app = document.getElementById('app');
async function boot() {
  if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('YOUR-PROJECT')) {
    app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'login-card' },
      h('img', { src: 'av-black.png', class: 'login-logo', alt: 'A Ventures' }),
      h('h2', {}, 'Almost there'),
      h('p', {}, 'Open config.js and paste your Supabase URL and anon key, then reload this page.'))));
    return;
  }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderLogin();
  const { data: me, error } = await sb.rpc('claim_membership');
  if (error || !me || !me.id) return renderNotInvited(session.user.email);
  S.me = me;
  try { await loadDirectory(); } catch (e) { return fail(e, 'Could not load the board'); }
  if (S.me.is_admin) document.body.classList.add('is-admin');
  renderShell();
  subscribeRealtime();
  refreshUnread();
  window.addEventListener('hashchange', route);
  route();
}
sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') location.reload(); });

function loginLogos() {
  return h('div', { class: 'login-family' },
    h('img', { src: 'av-black.png', alt: 'A Ventures' }), h('img', { src: 'brain-black.png', alt: 'Brain' }), h('img', { src: 'leil-black.png', alt: 'Leil' }));
}
function renderLogin() {
  document.body.dataset.brand = 'av';
  const email = h('input', { class: 'input', type: 'email', placeholder: 'name@aventuresgroup.org', autocomplete: 'email' });
  const msg = h('p', { class: 'login-msg' });
  const btn = h('button', { class: 'btn primary wide' }, 'Send me a sign-in link');
  const step1 = h('form', { class: 'login-form', onsubmit: async (e) => {
    e.preventDefault();
    const addr = email.value.trim().toLowerCase();
    if (!addr) return;
    btn.disabled = true; msg.textContent = 'Checking…'; msg.className = 'login-msg';
    const { data: ok, error: e1 } = await sb.rpc('is_invited', { p_email: addr });
    if (e1) { btn.disabled = false; msg.textContent = e1.message; msg.className = 'login-msg err'; return; }
    if (!ok) { btn.disabled = false; msg.textContent = "This email isn't on the team list. Ask Sherif to add you."; msg.className = 'login-msg err'; return; }
    const { error } = await sb.auth.signInWithOtp({ email: addr, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    btn.disabled = false;
    if (error) { msg.textContent = error.message; msg.className = 'login-msg err'; return; }
    renderCodeStep(addr);
  } }, h('label', { class: 'field' }, h('span', {}, 'Work email'), email), btn, msg);
  app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'login-card' },
    h('img', { src: 'av-black.png', class: 'login-logo', alt: 'A Ventures' }),
    h('h2', {}, 'Team Board'),
    h('p', { class: 'muted' }, 'Sign in with your email. No password needed.'),
    step1), loginLogos()));
  email.focus();
}
function renderCodeStep(addr) {
  const code = h('input', { class: 'input code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, placeholder: '123456' });
  const msg = h('p', { class: 'login-msg' });
  app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'login-card' },
    h('img', { src: 'av-black.png', class: 'login-logo', alt: 'A Ventures' }),
    h('h2', {}, 'Check your email'),
    h('p', { class: 'muted' }, 'We sent a sign-in link to ', h('b', {}, addr), '. Open it on this device, or type the code from the email here.'),
    h('form', { class: 'login-form', onsubmit: async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.verifyOtp({ email: addr, token: code.value.trim(), type: 'email' });
      if (error) { msg.textContent = error.message; msg.className = 'login-msg err'; return; }
      location.reload();
    } }, h('label', { class: 'field' }, h('span', {}, 'Code'), code), h('button', { class: 'btn primary wide' }, 'Sign in'), msg),
    h('button', { class: 'link-btn', onclick: renderLogin }, 'Use a different email')), loginLogos()));
  code.focus();
}
function renderNotInvited(addr) {
  app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'login-card' },
    h('img', { src: 'av-black.png', class: 'login-logo', alt: 'A Ventures' }),
    h('h2', {}, 'Not on the team list'),
    h('p', {}, `${addr} isn't set up on the board yet, or has been switched off. Ask Sherif to add you.`),
    h('button', { class: 'btn', onclick: () => sb.auth.signOut() }, 'Sign out'))));
}

// ------------------------------------------------------------------ shell
function renderShell() {
  app.replaceChildren(
    h('div', { class: 'shell' },
      h('aside', { class: 'sidebar', id: 'sidebar' }),
      h('div', { class: 'scrim', onclick: () => toggleSidebar(false) }),
      h('div', { class: 'main' },
        h('header', { class: 'topbar' },
          h('button', { class: 'icon-btn only-mobile', onclick: () => toggleSidebar(true), 'aria-label': 'Menu' }, icon('menu')),
          h('button', { class: 'btn create', onclick: () => createTaskDialog() }, icon('plus'), h('span', {}, 'Create')),
          h('form', { class: 'search', onsubmit: (e) => { e.preventDefault(); const v = e.target.q.value.trim(); if (v) go('/search?q=' + encodeURIComponent(v)); } },
            icon('search'), h('input', { name: 'q', placeholder: 'Search tasks', autocomplete: 'off' })),
          h('div', { class: 'grow' }),
          h('button', { class: 'me-btn', onclick: (e) => menu(e.currentTarget, [
            { label: `Signed in as ${S.me.full_name}`, run: () => {} },
            { label: 'Sign out', run: () => sb.auth.signOut() },
          ]) }, avatar(S.me.id, 30))),
        h('div', { class: 'content', id: 'content' })),
      h('div', { class: 'pane-wrap', id: 'pane-wrap' })));
  renderSidebar();
}
function toggleSidebar(open) { S.sidebarOpen = open; document.body.classList.toggle('sidebar-open', open); }
function setBrand(ws) { S.ws = ws; localStorage.setItem('ws', ws); document.body.dataset.brand = ws; renderSidebar(); }

function renderSidebar() {
  const sb_ = $('#sidebar'); if (!sb_) return;
  document.body.dataset.brand = S.ws;
  const r = parseRoute();
  const cur = r.parts.join('/');
  const nav = (path, label, ic, extra) => h('a', { class: 'nav ' + (cur === path.slice(1) ? 'active' : ''), href: '#' + path, onclick: () => toggleSidebar(false) }, icon(ic), h('span', {}, label), extra);
  const teams = S.teams.filter((t) => t.workspace_id === S.ws);
  sb_.replaceChildren(
    h('button', { class: 'brand-switch', title: 'Switch company', onclick: (e) => menu(e.currentTarget, S.workspaces.map((w) => ({ label: w.name, run: () => { setBrand(w.id); go('/home'); } }))) },
      h('img', { src: BRANDS[S.ws]?.dark || BRANDS.av.dark, alt: BRANDS[S.ws]?.name || '' }), h('span', { class: 'caret' }, '▾')),
    h('nav', { class: 'navs' },
      nav('/home', 'Home', 'home'),
      nav('/my-tasks', 'My tasks', 'tasks'),
      nav('/inbox', 'Inbox', 'inbox', h('span', { class: 'badge', id: 'unread', hidden: !S.unread }, S.unread))),
    h('div', { class: 'side-head' }, h('span', {}, 'Projects'),
      h('button', { class: 'icon-btn sm', title: 'New project', onclick: () => createProjectDialog() }, icon('plus'))),
    h('div', { class: 'teams' }, teams.map((t) => {
      const projs = S.projects.filter((p) => p.team_id === t.id && !p.archived);
      const collapsed = S.collapsedTeams.has(t.id);
      return h('div', { class: 'team' },
        h('button', { class: 'team-name', onclick: () => { collapsed ? S.collapsedTeams.delete(t.id) : S.collapsedTeams.add(t.id); localStorage.setItem('collapsedTeams', JSON.stringify([...S.collapsedTeams])); renderSidebar(); } },
          h('span', { class: 'tri' }, collapsed ? '▸' : '▾'), t.name),
        collapsed ? null : projs.map((p) => h('a', { class: 'proj ' + (r.parts[1] === p.id ? 'active' : ''), href: `#/project/${p.id}/${p.default_view}`, onclick: () => toggleSidebar(false) },
          h('span', { class: 'swatch', style: { background: p.color } }), h('span', { class: 'pname' }, p.name), p.is_private ? icon('lock', 'ic tiny') : null)));
    })),
    h('div', { class: 'grow' }),
    S.me.is_admin ? nav('/admin', 'Admin', 'gear') : h('span'),
    h('div', { class: 'side-foot' }, h('span', {}, 'A Ventures Holding · Brain · Leil')));
}

// ------------------------------------------------------------------ router
let routeToken = 0;
async function route() {
  const r = parseRoute();
  const token = ++routeToken;
  renderSidebar();
  const [view, id, sub] = r.parts;
  const content = $('#content');
  const keyNow = view + '/' + (id || '') + '/' + (sub || '') + '/' + r.q.get('q');
  if (content.dataset.key !== keyNow) {
    content.dataset.key = keyNow;
    content.replaceChildren(h('div', { class: 'loading' }, 'Loading…'));
    try {
      if (view === 'home') await renderHome(content);
      else if (view === 'my-tasks') await renderMyTasks(content);
      else if (view === 'inbox') await renderInbox(content);
      else if (view === 'project') await renderProject(content, id, sub || 'board');
      else if (view === 'search') await renderSearch(content, r.q.get('q') || '');
      else if (view === 'admin') await renderAdmin(content);
      else await renderHome(content);
    } catch (e) { if (token === routeToken) content.replaceChildren(h('div', { class: 'empty' }, 'Could not load this page. ', e.message || '')); console.error(e); }
  }
  if (r.task) renderPane(r.task); else $('#pane-wrap').replaceChildren();
  document.body.classList.toggle('pane-open', !!r.task);
}
async function refreshView() {
  const c = $('#content'); if (!c) return;
  c.dataset.key = ''; await route();
}

// ------------------------------------------------------------------ queries
const CARD_COLS = 'id,title,assignee_id,due_on,completed,completed_at,priority,urgency,parent_id,position,created_by,created_at,subtask_count,subtask_done,comment_count,attachment_count,evidence_count';
async function fetchProjectCards(projectId) {
  const [secs, links] = await Promise.all([
    sb.from('sections').select('*').eq('project_id', projectId).order('position'),
    sb.from('task_projects').select('task_id,section_id,position').eq('project_id', projectId),
  ]);
  if (secs.error) throw secs.error; if (links.error) throw links.error;
  const ids = links.data.map((l) => l.task_id);
  let cards = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await sb.from('task_cards').select(CARD_COLS).in('id', ids.slice(i, i + 150));
    if (error) throw error; cards = cards.concat(data);
  }
  const byId = new Map(cards.map((c) => [c.id, c]));
  const items = links.data.filter((l) => byId.has(l.task_id)).map((l) => ({ ...byId.get(l.task_id), section_id: l.section_id, tp_position: l.position }));
  return { sections: secs.data, items };
}

// ------------------------------------------------------------------ shared bits
function checkCircle(task, onToggle) {
  return h('button', { class: 'circle ' + (task.completed ? 'done' : ''), title: task.completed ? 'Mark incomplete' : 'Mark complete',
    onclick: async (e) => { e.stopPropagation(); await toggleComplete(task); onToggle?.(); } }, icon('check', 'ic tick'));
}
async function toggleComplete(task) {
  const next = !task.completed;
  const { error } = await sb.from('tasks').update({ completed: next }).eq('id', task.id);
  if (error) return fail(error);
  task.completed = next;
  if (next) celebrate();
}
function celebrate() {
  const b = h('div', { class: 'celebrate' }, icon('check'));
  document.body.append(b); setTimeout(() => b.remove(), 900);
}
function chips(task) {
  return [
    task.priority ? h('span', { class: 'chip pr-' + task.priority.toLowerCase() }, task.priority) : null,
    task.urgency ? h('span', { class: 'chip ur-' + (task.urgency === 'Urgent' ? 'urgent' : 'not') }, task.urgency) : null,
  ];
}
function metaIcons(task) {
  return [
    task.subtask_count ? h('span', { class: 'meta', title: 'Subtasks' }, icon('sub', 'ic tiny'), `${task.subtask_done}/${task.subtask_count}`) : null,
    task.comment_count ? h('span', { class: 'meta', title: 'Comments' }, icon('comment', 'ic tiny'), task.comment_count) : null,
    task.attachment_count ? h('span', { class: 'meta', title: task.evidence_count ? `${task.evidence_count} evidence file(s)` : 'Attachments' }, icon(task.evidence_count ? 'shield' : 'clip', 'ic tiny'), task.attachment_count) : null,
  ];
}
function applyFilters(items) {
  let out = items;
  if (S.filter === 'incomplete') out = out.filter((t) => !t.completed);
  if (S.filter === 'completed') out = out.filter((t) => t.completed);
  if (S.assigneeFilter === 'me') out = out.filter((t) => t.assignee_id === S.me.id);
  else if (S.assigneeFilter === 'none') out = out.filter((t) => !t.assignee_id);
  else if (S.assigneeFilter) out = out.filter((t) => t.assignee_id === S.assigneeFilter);
  return out;
}

// ------------------------------------------------------------------ HOME
async function renderHome(el) {
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const d = new Date();
  const { data: mine, error } = await sb.from('task_cards').select(CARD_COLS).eq('assignee_id', S.me.id).eq('completed', false).is('parent_id', null).order('due_on', { ascending: true, nullsFirst: false }).limit(200);
  if (error) throw error;
  const t = todayISO();
  const overdue = mine.filter((x) => x.due_on && x.due_on < t);
  const upcoming = mine.filter((x) => !x.due_on || x.due_on >= t);
  let tab = overdue.length ? 'overdue' : 'upcoming';
  const list = h('div', { class: 'home-list' });
  const drawList = () => {
    const rows = tab === 'overdue' ? overdue : upcoming;
    list.replaceChildren(...[...(rows.length ? rows.slice(0, 12).map((x) => taskRow(x, { onChange: () => refreshView() })) : [h('div', { class: 'empty small' }, tab === 'overdue' ? 'Nothing overdue.' : 'Nothing coming up.')]),
      rows.length > 12 ? h('a', { class: 'more-link', href: '#/my-tasks' }, `See all ${rows.length}`) : null].filter(Boolean));
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  };
  const tabs = h('div', { class: 'tabs' },
    h('button', { 'data-tab': 'upcoming', onclick: () => { tab = 'upcoming'; drawList(); } }, `Upcoming (${upcoming.length})`),
    h('button', { 'data-tab': 'overdue', onclick: () => { tab = 'overdue'; drawList(); } }, `Overdue (${overdue.length})`));
  const projs = projectsOfWs(S.ws);
  el.replaceChildren(h('div', { class: 'home' },
    h('div', { class: 'home-hero' },
      h('div', { class: 'home-date' }, d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
      h('h1', {}, `${greet}, ${S.me.full_name.split(' ')[0]}`),
      h('div', { class: 'home-stats' },
        h('span', {}, h('b', {}, mine.length), ' open tasks'),
        h('span', { class: overdue.length ? 'warn' : '' }, h('b', {}, overdue.length), ' overdue'))),
    h('div', { class: 'home-grid' },
      h('section', { class: 'card-box' }, h('div', { class: 'box-head' }, avatar(S.me.id, 32), h('h3', {}, 'My tasks'), h('a', { href: '#/my-tasks', class: 'more-link' }, 'Open')), tabs, list),
      h('section', { class: 'card-box' }, h('div', { class: 'box-head' }, h('h3', {}, `Projects · ${BRANDS[S.ws]?.name || ''}`),
        h('button', { class: 'btn sm', onclick: () => createProjectDialog() }, icon('plus'), 'New project')),
        h('div', { class: 'proj-grid' }, projs.map((p) => h('a', { class: 'proj-tile', href: `#/project/${p.id}/${p.default_view}` },
          h('span', { class: 'tile-icon', style: { background: p.color } }, initials(p.name)), h('span', { class: 'tile-name' }, p.name), p.is_private ? icon('lock', 'ic tiny') : null)))))));
  drawList();
}

// ------------------------------------------------------------------ task row (lists)
function taskRow(task, { onChange, showProject = false, parentTitle } = {}) {
  return h('div', { class: 'row ' + (task.completed ? 'is-done' : ''), onclick: () => openTask(task.id) },
    checkCircle(task, onChange),
    h('div', { class: 'row-title' }, h('span', { class: 'title-text' }, task.title),
      parentTitle ? h('span', { class: 'parent-hint' }, '‹ ' + parentTitle) : null,
      h('span', { class: 'row-meta' }, metaIcons(task))),
    h('div', { class: 'row-chips' }, chips(task)),
    h('div', { class: dueClass(task) }, fmtDue(task.due_on)),
    h('div', { class: 'row-av' }, avatar(task.assignee_id, 24)));
}

// ------------------------------------------------------------------ MY TASKS
async function renderMyTasks(el) {
  const showDone = sessionStorage.getItem('myDone') === '1';
  let q = sb.from('task_cards').select(CARD_COLS).eq('assignee_id', S.me.id).order('due_on', { ascending: true, nullsFirst: false }).limit(500);
  if (!showDone) q = q.eq('completed', false);
  const [{ data, error }, collab] = await Promise.all([q, sb.from('task_collaborators').select('task_id').eq('member_id', S.me.id)]);
  if (error) throw error;
  const collabIds = (collab.data || []).map((c) => c.task_id).filter((id) => !data.find((d) => d.id === id));
  let collabTasks = [];
  if (collabIds.length) {
    const r = await sb.from('task_cards').select(CARD_COLS).in('id', collabIds.slice(0, 200)).eq('completed', false);
    collabTasks = r.data || [];
  }
  const parentIds = [...new Set(data.filter((t) => t.parent_id).map((t) => t.parent_id))];
  const parents = new Map();
  if (parentIds.length) { const r = await sb.from('tasks').select('id,title').in('id', parentIds); (r.data || []).forEach((p) => parents.set(p.id, p.title)); }
  const t = todayISO(), wk = addDays(t, 7);
  const groups = [
    ['Overdue', data.filter((x) => !x.completed && x.due_on && x.due_on < t)],
    ['Today', data.filter((x) => !x.completed && x.due_on === t)],
    ['Next 7 days', data.filter((x) => !x.completed && x.due_on > t && x.due_on <= wk)],
    ['Later', data.filter((x) => !x.completed && x.due_on > wk)],
    ['No due date', data.filter((x) => !x.completed && !x.due_on)],
    ["Where you're in “Assigned To”", collabTasks],
    showDone ? ['Completed', data.filter((x) => x.completed).sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))] : null,
  ].filter(Boolean);
  el.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, avatar(S.me.id, 40), h('h1', {}, 'My tasks'), h('div', { class: 'grow' }),
      h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: showDone, onchange: (e) => { sessionStorage.setItem('myDone', e.target.checked ? '1' : '0'); refreshView(); } }), 'Show completed')),
    h('div', { class: 'list' },
      h('div', { class: 'list-head' }, h('div', {}), h('div', {}, 'Task name'), h('div', {}, ''), h('div', {}, 'Due date'), h('div', {}, '')),
      groups.map(([name, rows]) => collapsible(name, rows.length, rows.map((x) => taskRow(x, { onChange: refreshView, parentTitle: parents.get(x.parent_id) })))))));
}
function collapsible(name, count, rows, extra) {
  const key = 'col:' + name;
  let open = sessionStorage.getItem(key) !== '0';
  const body = h('div', { class: 'group-body', hidden: !open }, rows.length ? rows : h('div', { class: 'empty small' }, '—'), extra);
  const head = h('button', { class: 'group-head', onclick: () => { open = !open; sessionStorage.setItem(key, open ? '1' : '0'); body.hidden = !open; head.querySelector('.tri').textContent = open ? '▾' : '▸'; } },
    h('span', { class: 'tri' }, open ? '▾' : '▸'), h('span', {}, name), h('span', { class: 'count' }, count));
  return h('div', { class: 'group' }, head, body);
}

// ------------------------------------------------------------------ INBOX
async function renderInbox(el) {
  const { data, error } = await sb.from('notifications').select('*').eq('member_id', S.me.id).order('created_at', { ascending: false }).limit(150);
  if (error) throw error;
  el.replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('h1', {}, 'Inbox'), h('div', { class: 'grow' }),
      h('button', { class: 'btn sm', onclick: async () => { await sb.from('notifications').update({ read: true }).eq('member_id', S.me.id).eq('read', false); refreshUnread(); refreshView(); } }, 'Mark all as read')),
    data.length ? h('div', { class: 'inbox' }, data.map((n) => h('div', { class: 'note ' + (n.read ? '' : 'unread'), onclick: async () => {
      if (!n.read) { await sb.from('notifications').update({ read: true }).eq('id', n.id); refreshUnread(); }
      if (n.task_id) openTask(n.task_id);
    } }, avatar(n.actor_id, 32), h('div', { class: 'note-body' }, h('div', {}, n.body), h('div', { class: 'muted small' }, fmtWhen(n.created_at))), n.read ? null : h('span', { class: 'dot' }))))
      : h('div', { class: 'empty' }, "You're all caught up.")));
}

// ------------------------------------------------------------------ SEARCH
async function renderSearch(el, q) {
  const { data, error } = await sb.from('task_cards').select(CARD_COLS).ilike('title', `%${q.replace(/[%_]/g, '')}%`).order('completed').order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  el.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'page-head' }, h('h1', {}, `Search: “${q}”`), h('span', { class: 'muted' }, `${data.length} result${data.length === 1 ? '' : 's'}`)),
    h('div', { class: 'list' }, data.map((t) => taskRow(t, { onChange: refreshView })))));
}

// ------------------------------------------------------------------ PROJECT (board + list)
let currentProject = null;
async function renderProject(el, projectId, view) {
  const p = S.projects.find((x) => x.id === projectId);
  if (!p) { el.replaceChildren(h('div', { class: 'empty' }, "This project doesn't exist or you can't see it.")); return; }
  const ws = wsOfProject(p); if (ws && ws !== S.ws) setBrand(ws);
  const data = await fetchProjectCards(projectId);
  currentProject = { p, ...data };
  const viewBtn = (v, label) => h('a', { class: 'vtab ' + (view === v ? 'active' : ''), href: `#/project/${p.id}/${v}` }, label);
  const filterSel = h('select', { class: 'select sm', onchange: (e) => { S.filter = e.target.value; localStorage.setItem('filter', S.filter); drawBody(); } },
    [['all', 'All tasks'], ['incomplete', 'Incomplete tasks'], ['completed', 'Completed tasks']].map(([v, l]) => h('option', { value: v, selected: S.filter === v ? 'selected' : null }, l)));
  const whoSel = h('select', { class: 'select sm', onchange: (e) => { S.assigneeFilter = e.target.value; drawBody(); } },
    h('option', { value: '' }, 'Everyone'), h('option', { value: 'me', selected: S.assigneeFilter === 'me' ? 'selected' : null }, 'Just my tasks'), h('option', { value: 'none' }, 'Unassigned'),
    activeMembers().map((m) => h('option', { value: m.id, selected: S.assigneeFilter === m.id ? 'selected' : null }, m.full_name)));
  const body = h('div', { class: 'project-body' });
  const drawBody = () => view === 'list' ? drawList(body) : drawBoard(body);
  el.replaceChildren(h('div', { class: 'project' },
    h('div', { class: 'project-head' },
      h('span', { class: 'tile-icon lg', style: { background: p.color } }, initials(p.name)),
      h('div', {}, h('h1', {}, p.name, p.is_private ? icon('lock', 'ic tiny') : null),
        h('div', { class: 'vtabs' }, viewBtn('list', 'List'), viewBtn('board', 'Board'))),
      h('div', { class: 'grow' }),
      h('button', { class: 'icon-btn', title: 'Project options', onclick: (e) => projectMenu(e.currentTarget, p) }, icon('more'))),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn primary sm', onclick: () => quickAdd(currentProject.sections[0]?.id) }, icon('plus'), 'Add task'),
      h('div', { class: 'grow' }), filterSel, whoSel,
      h('button', { class: 'btn sm', onclick: addSection }, icon('plus'), 'Add section')),
    body));
  drawBody();
}
function projectMenu(anchor, p) {
  menu(anchor, [
    { label: 'Rename project', run: async () => { const n = await promptBox('Rename project', 'Name', p.name); if (n) { const { error } = await sb.from('projects').update({ name: n }).eq('id', p.id); if (error) return fail(error); p.name = n; renderSidebar(); refreshView(); } } },
    { label: 'Change colour', run: () => colourDialog(p) },
    { label: `Open in ${p.default_view === 'board' ? 'List' : 'Board'} view by default`, run: async () => { const v = p.default_view === 'board' ? 'list' : 'board'; await sb.from('projects').update({ default_view: v }).eq('id', p.id); p.default_view = v; renderSidebar(); toast('Saved'); } },
    S.me.is_admin ? { label: p.archived ? 'Unarchive' : 'Archive project', run: async () => { await sb.from('projects').update({ archived: !p.archived }).eq('id', p.id); p.archived = !p.archived; renderSidebar(); toast(p.archived ? 'Archived' : 'Restored'); } } : null,
  ]);
}
function colourDialog(p) {
  modal('Project colour', h('div', { class: 'swatches' }, PROJECT_COLORS.map((c) => h('button', { class: 'swatch-btn', style: { background: c }, onclick: async () => {
    const { error } = await sb.from('projects').update({ color: c }).eq('id', p.id); if (error) return fail(error);
    p.color = c; document.querySelector('.modal-wrap')?.remove(); renderSidebar(); refreshView();
  } }))));
}
async function addSection() {
  const name = await promptBox('Add section', 'Section name', '', 'e.g. In Review');
  if (!name) return;
  const last = currentProject.sections.at(-1);
  const { error } = await sb.from('sections').insert({ project_id: currentProject.p.id, name, position: (last?.position || 0) + 1024 });
  if (error) return fail(error); refreshView();
}
function sectionMenu(anchor, s) {
  menu(anchor, [
    { label: 'Rename section', run: async () => { const n = await promptBox('Rename section', 'Name', s.name); if (n) { const { error } = await sb.from('sections').update({ name: n }).eq('id', s.id); if (error) return fail(error); refreshView(); } } },
    S.me.is_admin ? { label: 'Delete section', kind: 'danger', run: async () => {
      const n = currentProject.items.filter((t) => t.section_id === s.id).length;
      if (!(await confirmBox('Delete section', n ? `${n} task(s) in “${s.name}” will move to the first section. No task is deleted.` : `Delete “${s.name}”?`, 'Delete section'))) return;
      const first = currentProject.sections.find((x) => x.id !== s.id);
      if (n && first) await sb.from('task_projects').update({ section_id: first.id }).eq('project_id', currentProject.p.id).eq('section_id', s.id);
      const { error } = await sb.from('sections').delete().eq('id', s.id); if (error) return fail(error); refreshView();
    } } : null,
  ]);
}
const sortItems = (arr) => arr.sort((a, b) => a.tp_position - b.tp_position || (a.created_at || '').localeCompare(b.created_at || ''));
const isAbandoned = (s) => /abandon/i.test(s?.name || '');

// --- Board
function drawBoard(body) {
  const { sections, items } = currentProject;
  const shown = applyFilters(items);
  const cols = sections.map((s) => {
    const cards = sortItems(shown.filter((t) => t.section_id === s.id));
    const list = h('div', { class: 'col-cards', 'data-section': s.id }, cards.map((t) => boardCard(t)));
    enableDrop(list, s);
    return h('div', { class: 'col' },
      h('div', { class: 'col-head' }, h('span', { class: 'col-name', ondblclick: (e) => sectionMenu(e.currentTarget, s) }, s.name), h('span', { class: 'count' }, cards.length),
        h('div', { class: 'grow' }),
        h('button', { class: 'icon-btn sm', title: 'Add task', onclick: () => quickAdd(s.id) }, icon('plus')),
        h('button', { class: 'icon-btn sm', title: 'Section options', onclick: (e) => sectionMenu(e.currentTarget, s) }, icon('more'))),
      list,
      inlineAdd(s.id));
  });
  const orphans = shown.filter((t) => !t.section_id || !sections.find((s) => s.id === t.section_id));
  if (orphans.length) cols.unshift(h('div', { class: 'col' }, h('div', { class: 'col-head' }, h('span', { class: 'col-name' }, 'No section'), h('span', { class: 'count' }, orphans.length)), h('div', { class: 'col-cards' }, orphans.map(boardCard))));
  body.replaceChildren(h('div', { class: 'board' }, cols, h('button', { class: 'col add-col', onclick: addSection }, icon('plus'), 'Add section')));
}
function boardCard(t) {
  const card = h('div', { class: 'card ' + (t.completed ? 'is-done' : ''), draggable: 'true', 'data-id': t.id, onclick: () => openTask(t.id) },
    h('div', { class: 'card-top' }, checkCircle(t, () => refreshView()), h('div', { class: 'card-title' }, t.title)),
    (t.priority || t.urgency) ? h('div', { class: 'card-chips' }, chips(t)) : null,
    h('div', { class: 'card-foot' }, avatar(t.assignee_id, 22), h('span', { class: dueClass(t) }, fmtDue(t.due_on)), h('div', { class: 'grow' }), metaIcons(t)));
  card.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; card.classList.add('dragging'); document.body.classList.add('is-dragging'); });
  card.addEventListener('dragend', () => { card.classList.remove('dragging'); document.body.classList.remove('is-dragging'); document.querySelectorAll('.drop-marker').forEach((m) => m.remove()); });
  return card;
}
function enableDrop(list, section) {
  const marker = h('div', { class: 'drop-marker' });
  const after = (y) => [...list.querySelectorAll('.card:not(.dragging)')].find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
  list.addEventListener('dragover', (e) => { e.preventDefault(); const nxt = after(e.clientY); nxt ? list.insertBefore(marker, nxt) : list.append(marker); });
  list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) marker.remove(); });
  list.addEventListener('drop', async (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const nextCard = marker.nextElementSibling?.classList.contains('card') ? marker.nextElementSibling : null;
    const prevCard = marker.previousElementSibling?.classList.contains('card') ? marker.previousElementSibling : null;
    marker.remove();
    await moveTask(id, section, prevCard?.dataset.id, nextCard?.dataset.id);
  });
}
async function moveTask(id, section, prevId, nextId) {
  const item = currentProject.items.find((t) => t.id === id); if (!item) return;
  const pos = (tid) => currentProject.items.find((t) => t.id === tid)?.tp_position;
  const a = prevId ? pos(prevId) : null, b = nextId ? pos(nextId) : null;
  let p = a != null && b != null ? (a + b) / 2 : a != null ? a + 1024 : b != null ? b - 1024 : 0;
  const changingSection = item.section_id !== section.id;
  if (changingSection && isAbandoned(section)) {
    const reason = await promptBox('Abandon this task', 'Why is it being abandoned? (goes in the comments)', '', 'Reason');
    if (!reason) return;
    await sb.from('stories').insert({ task_id: id, author_id: S.me.id, body: `Abandoned — reason: ${reason}` });
  }
  item.section_id = section.id; item.tp_position = p;
  drawBoard($('.project-body'));
  const { error } = await sb.from('task_projects').update({ section_id: section.id, position: p }).eq('task_id', id).eq('project_id', currentProject.p.id);
  if (error) { fail(error); refreshView(); }
}
function inlineAdd(sectionId) {
  const wrap = h('div', { class: 'inline-add' });
  const btn = h('button', { class: 'add-btn', onclick: () => {
    const inp = h('textarea', { class: 'input', rows: 2, placeholder: 'Write a task name' });
    let done = false;
    const save = async () => { if (done) return; done = true; const v = inp.value.trim(); wrap.replaceChildren(btn); if (v) await createTask({ title: v, projectId: currentProject.p.id, sectionId }); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') wrap.replaceChildren(btn); });
    inp.addEventListener('blur', save);
    wrap.replaceChildren(inp); inp.focus();
  } }, icon('plus'), 'Add task');
  wrap.append(btn); return wrap;
}
async function quickAdd(sectionId) {
  createTaskDialog({ projectId: currentProject?.p.id, sectionId });
}

// --- List
function drawList(body) {
  const { sections, items } = currentProject;
  const shown = applyFilters(items);
  body.replaceChildren(h('div', { class: 'list' },
    h('div', { class: 'list-head' }, h('div', {}), h('div', {}, 'Task name'), h('div', {}, 'Priority · Urgency'), h('div', {}, 'Due date'), h('div', {}, 'Assignee')),
    sections.map((s) => {
      const rows = sortItems(shown.filter((t) => t.section_id === s.id));
      const add = h('div', { class: 'row add-row', onclick: async (e) => {
        const row = e.currentTarget;
        const inp = h('input', { class: 'input', placeholder: 'Write a task name, press Enter' });
        let done = false;
        const save = async () => { if (done) return; done = true; const v = inp.value.trim(); if (v) await createTask({ title: v, projectId: currentProject.p.id, sectionId: s.id }); else row.replaceChildren(icon('plus'), 'Add task…'); };
        inp.addEventListener('keydown', (k) => { if (k.key === 'Enter') save(); if (k.key === 'Escape') inp.blur(); });
        inp.addEventListener('blur', save);
        row.replaceChildren(inp); inp.focus();
      } }, icon('plus'), 'Add task…');
      const g = collapsible(s.name, rows.length, rows.map((t) => taskRow(t, { onChange: refreshView })), add);
      g.querySelector('.group-head').append(h('span', { class: 'grow' }), h('span', { class: 'icon-btn sm', onclick: (e) => { e.stopPropagation(); sectionMenu(e.currentTarget, s); } }, icon('more')));
      return g;
    })));
}

// ------------------------------------------------------------------ create task
async function createTask({ title, projectId, sectionId, assignee_id = null, due_on = null, priority = null, urgency = null, parent_id = null, notes = '' }) {
  // The id is made here so the new row never has to be read back during the insert itself.
  const t = { id: newId(), title, notes, assignee_id, due_on, priority, urgency, parent_id, created_by: S.me.id };
  const { error } = await sb.from('tasks').insert(t);
  if (error) { fail(error, 'Could not create the task'); return null; }
  if (projectId) {
    let section = sectionId;
    if (!section) { const { data: s } = await sb.from('sections').select('id').eq('project_id', projectId).order('position').limit(1); section = s?.[0]?.id || null; }
    const { data: top } = await sb.from('task_projects').select('position').eq('project_id', projectId).eq('section_id', section).order('position', { ascending: true }).limit(1);
    const position = (top?.[0]?.position ?? 1024) - 1024;
    const { error: e2 } = await sb.from('task_projects').insert({ task_id: t.id, project_id: projectId, section_id: section, position });
    if (e2) fail(e2, 'Task created but not added to the project');
  }
  if (!parent_id) refreshView();
  return t;
}
function createTaskDialog({ projectId, sectionId } = {}) {
  const projs = S.projects.filter((p) => !p.archived);
  const title = h('input', { class: 'input', placeholder: 'Task name' });
  const proj = h('select', { class: 'select' }, h('option', { value: '' }, '— No project (only you and the assignee see it) —'),
    S.workspaces.map((w) => h('optgroup', { label: w.name }, projs.filter((p) => wsOfProject(p) === w.id).map((p) => h('option', { value: p.id, selected: p.id === projectId ? 'selected' : null }, p.name)))));
  const sec = h('select', { class: 'select' });
  const loadSecs = async () => {
    sec.replaceChildren(); if (!proj.value) { sec.disabled = true; return; }
    sec.disabled = false;
    const { data } = await sb.from('sections').select('id,name').eq('project_id', proj.value).order('position');
    (data || []).forEach((s) => sec.append(h('option', { value: s.id, selected: s.id === sectionId ? 'selected' : null }, s.name)));
  };
  proj.addEventListener('change', () => { sectionId = null; loadSecs(); });
  loadSecs();
  const who = memberSelect(null);
  const due = h('input', { class: 'input', type: 'date' });
  const pr = h('select', { class: 'select' }, h('option', { value: '' }, '—'), PRIORITIES.map((p) => h('option', { value: p }, p)));
  const ur = h('select', { class: 'select' }, h('option', { value: '' }, '—'), URGENCIES.map((u) => h('option', { value: u }, u)));
  const notes = h('textarea', { class: 'input', rows: 4, placeholder: 'Description (optional)' });
  modal('New task', h('div', { class: 'form' },
    h('label', { class: 'field' }, h('span', {}, 'Task name'), title),
    h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Project'), proj), h('label', { class: 'field' }, h('span', {}, 'Section'), sec)),
    h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Assignee'), who), h('label', { class: 'field' }, h('span', {}, 'Due date'), due)),
    h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Priority'), pr), h('label', { class: 'field' }, h('span', {}, 'Urgency'), ur)),
    h('label', { class: 'field' }, h('span', {}, 'Description'), notes)), [
    { label: 'Cancel', run: (c) => c() },
    { label: 'Create task', kind: 'primary', run: async (c) => {
      if (!title.value.trim()) { title.focus(); return; }
      c();
      const t = await createTask({ title: title.value.trim(), projectId: proj.value || null, sectionId: sec.value || null, assignee_id: who.value || null,
        due_on: due.value || null, priority: pr.value || null, urgency: ur.value || null, notes: notes.value });
      if (t) { toast('Task created'); openTask(t.id); }
    } },
  ]);
}
function memberSelect(value, { allowNone = true } = {}) {
  const list = activeMembers();
  if (value && !list.find((m) => m.id === value) && S.members.get(value)) list.push(S.members.get(value));
  return h('select', { class: 'select' }, allowNone ? h('option', { value: '' }, 'No assignee') : null,
    list.map((m) => h('option', { value: m.id, selected: m.id === value ? 'selected' : null }, m.full_name + (m.active ? '' : ' (left)'))));
}

// ------------------------------------------------------------------ TASK PANE
let paneToken = 0;
async function renderPane(taskId) {
  const wrap = $('#pane-wrap');
  const token = ++paneToken;
  if (!wrap.firstChild || wrap.dataset.task !== taskId) wrap.replaceChildren(h('aside', { class: 'pane' }, h('div', { class: 'loading' }, 'Loading…')));
  wrap.dataset.task = taskId;
  const [tq, links, collabs, subs, stories, atts] = await Promise.all([
    sb.from('tasks').select('*').eq('id', taskId).maybeSingle(),
    sb.from('task_projects').select('project_id,section_id').eq('task_id', taskId),
    sb.from('task_collaborators').select('member_id').eq('task_id', taskId),
    sb.from('task_cards').select(CARD_COLS).eq('parent_id', taskId).order('position').order('created_at'),
    sb.from('stories').select('*').eq('task_id', taskId).order('created_at'),
    sb.from('attachments').select('*').eq('task_id', taskId).order('created_at'),
  ]);
  if (token !== paneToken) return;
  const t = tq.data;
  if (!t) { wrap.replaceChildren(h('aside', { class: 'pane' }, paneTop(null), h('div', { class: 'empty' }, "This task doesn't exist, or you can't see it."))); return; }
  let parent = null;
  if (t.parent_id) parent = (await sb.from('tasks').select('id,title').eq('id', t.parent_id).maybeSingle()).data;
  const secsByProject = new Map();
  for (const l of links.data || []) {
    const { data } = await sb.from('sections').select('id,name').eq('project_id', l.project_id).order('position');
    secsByProject.set(l.project_id, data || []);
  }
  if (token !== paneToken) return;

  const save = async (patch, msg) => {
    const { error } = await sb.from('tasks').update(patch).eq('id', t.id);
    if (error) return fail(error);
    Object.assign(t, patch); if (msg) toast(msg);
    refreshCardsSoon();
  };

  // title
  const title = h('textarea', { class: 'pane-title', rows: 1, value: t.title });
  const fit = () => { title.style.height = 'auto'; title.style.height = title.scrollHeight + 'px'; };
  title.addEventListener('input', fit); setTimeout(fit, 0);
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } });
  title.addEventListener('blur', () => { const v = title.value.trim(); if (v && v !== t.title) save({ title: v }); });

  // fields
  const who = memberSelect(t.assignee_id); who.addEventListener('change', () => save({ assignee_id: who.value || null }));
  const due = h('input', { class: 'input', type: 'date', value: t.due_on || '' }); due.addEventListener('change', () => save({ due_on: due.value || null }));
  const pr = h('select', { class: 'select' }, h('option', { value: '' }, '—'), PRIORITIES.map((p) => h('option', { value: p, selected: t.priority === p ? 'selected' : null }, p)));
  pr.addEventListener('change', () => save({ priority: pr.value || null }));
  const ur = h('select', { class: 'select' }, h('option', { value: '' }, '—'), URGENCIES.map((u) => h('option', { value: u, selected: t.urgency === u ? 'selected' : null }, u)));
  ur.addEventListener('change', () => save({ urgency: ur.value || null }));

  // projects
  const projRows = (links.data || []).map((l) => {
    const p = S.projects.find((x) => x.id === l.project_id);
    const sel = h('select', { class: 'select sm' }, (secsByProject.get(l.project_id) || []).map((s) => h('option', { value: s.id, selected: s.id === l.section_id ? 'selected' : null }, s.name)));
    sel.addEventListener('change', async () => {
      const target = (secsByProject.get(l.project_id) || []).find((s) => s.id === sel.value);
      if (isAbandoned(target)) {
        const reason = await promptBox('Abandon this task', 'Why is it being abandoned? (goes in the comments)', '', 'Reason');
        if (!reason) { sel.value = l.section_id; return; }
        await sb.from('stories').insert({ task_id: t.id, author_id: S.me.id, body: `Abandoned — reason: ${reason}` });
      }
      const { error } = await sb.from('task_projects').update({ section_id: sel.value }).eq('task_id', t.id).eq('project_id', l.project_id);
      if (error) return fail(error); l.section_id = sel.value; refreshCardsSoon(); renderPane(t.id);
    });
    return h('div', { class: 'proj-chip' }, h('span', { class: 'swatch', style: { background: p?.color || '#999' } }),
      h('a', { href: `#/project/${l.project_id}/${p?.default_view || 'board'}?task=${t.id}` }, p?.name || 'Hidden project'), sel,
      h('button', { class: 'icon-btn sm', title: 'Remove from this project', onclick: async () => {
        if (!(await confirmBox('Remove from project', `Take this task out of “${p?.name}”? The task itself is kept.`, 'Remove', ''))) return;
        const { error } = await sb.from('task_projects').delete().eq('task_id', t.id).eq('project_id', l.project_id);
        if (error) return fail(error); refreshCardsSoon(); renderPane(t.id);
      } }, icon('close')));
  });
  const addProj = h('select', { class: 'select sm ghost' }, h('option', { value: '' }, '+ Add to project'),
    S.workspaces.map((w) => h('optgroup', { label: w.name }, S.projects.filter((p) => !p.archived && wsOfProject(p) === w.id && !(links.data || []).find((l) => l.project_id === p.id)).map((p) => h('option', { value: p.id }, p.name)))));
  addProj.addEventListener('change', async () => {
    const pid = addProj.value; if (!pid) return;
    const { data: s } = await sb.from('sections').select('id').eq('project_id', pid).order('position').limit(1);
    const { error } = await sb.from('task_projects').insert({ task_id: t.id, project_id: pid, section_id: s?.[0]?.id || null, position: -Date.now() / 1000 });
    if (error) return fail(error); refreshCardsSoon(); renderPane(t.id);
  });

  // collaborators ("Assigned To")
  const collabIds = (collabs.data || []).map((c) => c.member_id);
  const collabAdd = h('select', { class: 'select sm ghost' }, h('option', { value: '' }, '+ Add person'),
    activeMembers().filter((m) => !collabIds.includes(m.id)).map((m) => h('option', { value: m.id }, m.full_name)));
  collabAdd.addEventListener('change', async () => {
    if (!collabAdd.value) return;
    const { error } = await sb.from('task_collaborators').insert({ task_id: t.id, member_id: collabAdd.value });
    if (error) return fail(error); renderPane(t.id);
  });
  const collabChips = collabIds.map((id) => h('span', { class: 'person-chip' }, avatar(id, 20), memberName(id),
    h('button', { class: 'x', title: 'Remove', onclick: async () => { const { error } = await sb.from('task_collaborators').delete().eq('task_id', t.id).eq('member_id', id); if (error) return fail(error); renderPane(t.id); } }, '×')));

  // description
  const notes = h('textarea', { class: 'pane-notes', placeholder: 'What is this task about?', value: t.notes || '' });
  const fitNotes = () => { notes.style.height = 'auto'; notes.style.height = Math.max(110, notes.scrollHeight) + 'px'; };
  notes.addEventListener('input', fitNotes); setTimeout(fitNotes, 0);
  notes.addEventListener('blur', () => { if (notes.value !== (t.notes || '')) save({ notes: notes.value }); });

  // subtasks
  const subList = h('div', { class: 'subtasks' }, (subs.data || []).map((s) => h('div', { class: 'sub ' + (s.completed ? 'is-done' : ''), onclick: () => openTask(s.id) },
    checkCircle(s, () => renderPane(t.id)), h('span', { class: 'sub-title' }, s.title), h('span', { class: dueClass(s) }, fmtDue(s.due_on)), avatar(s.assignee_id, 20))));
  const subAdd = h('button', { class: 'add-btn', onclick: () => {
    const inp = h('input', { class: 'input', placeholder: 'Subtask name, press Enter' });
    inp.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' && inp.value.trim()) { const v = inp.value.trim(); inp.value = ''; await createTask({ title: v, parent_id: t.id }); renderPane(t.id); }
      if (e.key === 'Escape') renderPane(t.id);
    });
    subAdd.replaceWith(inp); inp.focus();
  } }, icon('plus'), 'Add subtask');

  // attachments
  const fileInput = h('input', { type: 'file', multiple: true, hidden: true, onchange: async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const asEvidence = await confirmBox('Upload', `Mark ${files.length > 1 ? 'these files' : 'this file'} as evidence (signed file, reply, transfer advice, confirmation)?`, 'Yes, evidence', 'primary');
    for (const f of files) {
      const path = `${t.id}/${newId()}-${f.name.replace(/[^\w.\- ]+/g, '_')}`;
      const up = await sb.storage.from('attachments').upload(path, f, { contentType: f.type || 'application/octet-stream' });
      if (up.error) { fail(up.error, `Upload failed for ${f.name}`); continue; }
      const { error } = await sb.from('attachments').insert({ task_id: t.id, storage_path: path, file_name: f.name, mime_type: f.type, size_bytes: f.size, is_evidence: asEvidence, uploaded_by: S.me.id });
      if (error) fail(error);
      else await sb.from('stories').insert({ task_id: t.id, author_id: S.me.id, body: `Attached ${asEvidence ? 'evidence' : 'a file'}: ${f.name}` });
    }
    toast('Uploaded'); refreshCardsSoon(); renderPane(t.id);
  } });
  const attList = h('div', { class: 'atts' }, (atts.data || []).map((a) => h('div', { class: 'att' },
    icon(a.is_evidence ? 'shield' : 'clip', 'ic' + (a.is_evidence ? ' ev' : '')),
    h('button', { class: 'link-btn att-name', onclick: async () => {
      const { data, error } = await sb.storage.from('attachments').createSignedUrl(a.storage_path, 120);
      if (error) return fail(error, 'Could not open the file'); window.open(data.signedUrl, '_blank', 'noopener');
    } }, a.file_name),
    h('span', { class: 'muted small' }, `${fmtSize(a.size_bytes)} · ${memberName(a.uploaded_by)} · ${fmtWhen(a.created_at)}`),
    h('label', { class: 'toggle small', title: 'Evidence' }, h('input', { type: 'checkbox', checked: a.is_evidence, onchange: async (e) => { await sb.from('attachments').update({ is_evidence: e.target.checked }).eq('id', a.id); refreshCardsSoon(); } }), 'Evidence'),
    S.me.is_admin ? h('button', { class: 'icon-btn sm', title: 'Delete file', onclick: async () => {
      if (!(await confirmBox('Delete file', `Delete “${a.file_name}”?`, 'Delete'))) return;
      await sb.storage.from('attachments').remove([a.storage_path]);
      const { error } = await sb.from('attachments').delete().eq('id', a.id); if (error) return fail(error); renderPane(t.id);
    } }, icon('close')) : null)));

  // activity
  let showAll = sessionStorage.getItem('showActivity') === '1';
  const feed = h('div', { class: 'feed' });
  const drawFeed = () => {
    const items = (stories.data || []).filter((s) => showAll || s.kind === 'comment');
    const hidden = (stories.data || []).length - items.length;
    feed.replaceChildren(h('div', {},
      h('div', { class: 'feed-meta muted small' }, `Created by ${memberName(t.created_by)} · ${fmtWhen(t.created_at)}`,
        t.asana_gid ? ' · moved from Asana' : '',
        h('button', { class: 'link-btn', onclick: () => { showAll = !showAll; sessionStorage.setItem('showActivity', showAll ? '1' : '0'); drawFeed(); } },
          showAll ? 'Show comments only' : `Show all activity${hidden ? ` (${hidden})` : ''}`)),
      items.map((s) => s.kind === 'system'
        ? h('div', { class: 'story sys' }, h('span', {}, s.body), h('span', { class: 'muted' }, ' · ' + fmtWhen(s.created_at)))
        : h('div', { class: 'story' }, avatar(s.author_id, 28), h('div', { class: 'story-body' },
          h('div', {}, h('b', {}, memberName(s.author_id)), h('span', { class: 'muted small' }, '  ' + fmtWhen(s.created_at))),
          h('div', { class: 'story-text' }, s.body))))));
  };
  drawFeed();
  const comment = h('textarea', { class: 'input', rows: 2, placeholder: 'Add a comment…' });
  const postComment = async () => {
    const v = comment.value.trim(); if (!v) return;
    const { error } = await sb.from('stories').insert({ task_id: t.id, author_id: S.me.id, body: v });
    if (error) return fail(error); comment.value = ''; refreshCardsSoon(); renderPane(t.id);
  };
  comment.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) postComment(); });

  const field = (label, ...ctrl) => h('div', { class: 'f-row' }, h('div', { class: 'f-label' }, label), h('div', { class: 'f-ctrl' }, ctrl));
  const completeBtn = h('button', { class: 'btn sm complete-btn ' + (t.completed ? 'done' : ''), onclick: async () => { await toggleComplete(t); refreshCardsSoon(); renderPane(t.id); } },
    icon('check'), t.completed ? 'Completed' : 'Mark complete');
  const evidenceNote = t.completed && !(atts.data || []).some((a) => a.is_evidence)
    ? h('div', { class: 'note-bar' }, icon('shield', 'ic tiny'), 'Closed without evidence attached. Attach the signed file, reply or transfer advice if you have it.') : null;

  wrap.replaceChildren(h('aside', { class: 'pane' },
    paneTop(t, completeBtn, () => fileInput.click()),
    h('div', { class: 'pane-scroll' },
      parent ? h('a', { class: 'crumb', href: '#', onclick: (e) => { e.preventDefault(); openTask(parent.id); } }, '‹ ' + parent.title) : null,
      evidenceNote,
      title,
      h('div', { class: 'fields' },
        field('Assignee', avatar(t.assignee_id, 24), who),
        field('Due date', due, t.due_on ? h('span', { class: dueClass(t) }, fmtDue(t.due_on)) : null),
        t.parent_id ? null : field('Projects', h('div', { class: 'proj-chips' }, projRows, addProj)),
        field('Priority', pr),
        field('Urgency', ur),
        field('Assigned To', h('div', { class: 'people' }, collabChips, collabAdd))),
      h('h4', {}, 'Description'), notes,
      h('h4', {}, 'Subtasks'), subList, subAdd,
      h('h4', {}, 'Attachments ', h('button', { class: 'link-btn', onclick: () => fileInput.click() }, '+ Add file')), attList, fileInput,
      h('h4', {}, 'Activity'), feed),
    h('div', { class: 'composer' }, avatar(S.me.id, 28), comment, h('button', { class: 'btn primary sm', onclick: postComment }, 'Comment'))));
}
function paneTop(t, completeBtn, onAttach) {
  return h('div', { class: 'pane-top' },
    completeBtn || null, h('div', { class: 'grow' }),
    t ? h('button', { class: 'icon-btn', title: 'Attach a file', onclick: onAttach }, icon('clip')) : null,
    t ? h('button', { class: 'icon-btn', title: 'Copy link', onclick: () => { navigator.clipboard?.writeText(location.href); toast('Link copied'); } }, icon('link')) : null,
    t && S.me.is_admin ? h('button', { class: 'icon-btn', title: 'More', onclick: (e) => menu(e.currentTarget, [
      { label: 'Delete task', kind: 'danger', run: async () => {
        if (!(await confirmBox('Delete task', `Delete “${t.title}” and its subtasks for everyone? This cannot be undone.`, 'Delete task'))) return;
        const { error, count } = await sb.from('tasks').delete({ count: 'exact' }).eq('id', t.id);
        if (error) return fail(error); if (!count) return toast('Only an admin can delete tasks.', 'err');
        toast('Task deleted'); closeTask(); refreshView();
      } },
    ]) }, icon('more')) : null,
    h('button', { class: 'icon-btn', title: 'Close', onclick: closeTask }, icon('close')));
}
let cardsTimer = null;
function refreshCardsSoon() { clearTimeout(cardsTimer); cardsTimer = setTimeout(() => { const c = $('#content'); if (c) { c.dataset.key = ''; const r = parseRoute(); routeKeepPane(r); } }, 400); }
async function routeKeepPane() {
  const r = parseRoute(); const content = $('#content'); const [view, id, sub] = r.parts;
  content.dataset.key = view + '/' + (id || '') + '/' + (sub || '') + '/' + r.q.get('q');
  const keepScroll = $('.board')?.scrollLeft;
  try {
    if (view === 'project') await renderProject(content, id, sub || 'board');
    else if (view === 'my-tasks') await renderMyTasks(content);
    else if (view === 'home') await renderHome(content);
    else if (view === 'search') await renderSearch(content, r.q.get('q') || '');
  } catch (e) { console.error(e); }
  if (keepScroll && $('.board')) $('.board').scrollLeft = keepScroll;
}

// ------------------------------------------------------------------ create project
function createProjectDialog() {
  const name = h('input', { class: 'input', placeholder: 'Project name' });
  const team = h('select', { class: 'select' }, S.workspaces.map((w) => h('optgroup', { label: w.name },
    S.teams.filter((t) => t.workspace_id === w.id).map((t) => h('option', { value: t.id, selected: t.workspace_id === S.ws ? 'selected' : null }, t.name)))));
  const tmpl = h('select', { class: 'select' },
    h('option', { value: 'kanban' }, 'Portfolio Kanban columns (Diagnosed → Abandoned)'),
    h('option', { value: 'simple' }, 'To do · Doing · Done'),
    h('option', { value: 'blank' }, 'One empty section'));
  const priv = h('input', { type: 'checkbox' });
  modal('New project', h('div', { class: 'form' },
    h('label', { class: 'field' }, h('span', {}, 'Name'), name),
    h('label', { class: 'field' }, h('span', {}, 'Team'), team),
    h('label', { class: 'field' }, h('span', {}, 'Columns'), tmpl),
    h('label', { class: 'toggle' }, priv, 'Private (only admins and people you add can see it)')), [
    { label: 'Cancel', run: (c) => c() },
    { label: 'Create project', kind: 'primary', run: async (c) => {
      if (!name.value.trim()) return name.focus();
      c();
      const p = { id: newId(), name: name.value.trim(), team_id: team.value, is_private: priv.checked, created_by: S.me.id, archived: false, default_view: 'board',
        color: PROJECT_COLORS[Math.floor(Math.random() * PROJECT_COLORS.length)], position: S.projects.length };
      const { error } = await sb.from('projects').insert(p);
      if (error) return fail(error, 'Could not create the project');
      const cols = tmpl.value === 'kanban' ? ['Diagnosed — ready to pull', 'Backlog', 'In Progress', 'Blocked — waiting on others', 'Pending Approval — our decision', 'Completed', 'Abandoned']
        : tmpl.value === 'simple' ? ['To do', 'Doing', 'Done'] : ['To do'];
      await sb.from('sections').insert(cols.map((n, i) => ({ project_id: p.id, name: n, position: i * 1024 })));
      S.projects.push(p); renderSidebar(); go(`/project/${p.id}/board`);
    } },
  ]);
}

// ------------------------------------------------------------------ ADMIN
async function renderAdmin(el) {
  if (!S.me.is_admin) { el.replaceChildren(h('div', { class: 'empty' }, 'Admins only.')); return; }
  await loadDirectory();
  const members = [...S.members.values()].sort((a, b) => (b.active - a.active) || a.full_name.localeCompare(b.full_name));
  const memberRow = (m) => {
    const name = h('input', { class: 'input sm', value: m.full_name });
    const email = h('input', { class: 'input sm', value: m.email || '', placeholder: 'email' });
    const admin = h('input', { type: 'checkbox', checked: m.is_admin });
    const active = h('input', { type: 'checkbox', checked: m.active });
    return h('tr', {}, h('td', {}, avatar(m.id, 26)), h('td', {}, name), h('td', {}, email),
      h('td', { class: 'c' }, admin), h('td', { class: 'c' }, active), h('td', {}, m.user_id ? h('span', { class: 'pill ok' }, 'Signed in') : h('span', { class: 'pill' }, 'Not yet')),
      h('td', {}, h('button', { class: 'btn sm', onclick: async () => {
        if (m.id === S.me.id && (!admin.checked || !active.checked)) return toast("You can't remove your own admin access.", 'err');
        const { error } = await sb.from('members').update({ full_name: name.value.trim(), email: email.value.trim().toLowerCase() || null, is_admin: admin.checked, active: active.checked }).eq('id', m.id);
        if (error) return fail(error); toast('Saved'); await loadDirectory();
      } }, 'Save')));
  };
  const nn = h('input', { class: 'input sm', placeholder: 'Full name' });
  const ne = h('input', { class: 'input sm', placeholder: 'email@company.com', type: 'email' });
  const na = h('input', { type: 'checkbox' });
  const teamRows = S.workspaces.map((w) => h('div', { class: 'admin-ws' }, h('h4', {}, w.name),
    S.teams.filter((t) => t.workspace_id === w.id).map((t) => h('div', { class: 'admin-team' }, h('b', {}, t.name),
      h('div', { class: 'admin-projects' }, S.projects.filter((p) => p.team_id === t.id).map((p) => h('div', { class: 'admin-proj' },
        h('span', { class: 'swatch', style: { background: p.color } }), h('span', { class: p.archived ? 'muted' : '' }, p.name + (p.archived ? ' (archived)' : '')),
        h('div', { class: 'grow' }),
        h('label', { class: 'toggle small' }, h('input', { type: 'checkbox', checked: p.is_private, onchange: async (e) => { await sb.from('projects').update({ is_private: e.target.checked }).eq('id', p.id); p.is_private = e.target.checked; renderSidebar(); } }), 'Private'),
        p.is_private ? h('button', { class: 'btn sm', onclick: () => privateMembersDialog(p) }, 'Who can see') : null,
        h('select', { class: 'select sm', onchange: async (e) => { await sb.from('projects').update({ team_id: e.target.value }).eq('id', p.id); p.team_id = e.target.value; renderSidebar(); refreshView(); } },
          S.teams.map((tt) => h('option', { value: tt.id, selected: tt.id === p.team_id ? 'selected' : null }, `${S.workspaces.find((x) => x.id === tt.workspace_id)?.name} · ${tt.name}`))),
        h('button', { class: 'btn sm danger', onclick: async () => {
          const typed = await promptBox('Delete project', `Type the project name to delete “${p.name}”. Tasks that live only in this project will be kept but will no longer appear on any board.`, '', p.name);
          if (typed !== p.name) return typed !== null && toast('Name did not match. Nothing deleted.', 'err');
          const { error } = await sb.from('projects').delete().eq('id', p.id); if (error) return fail(error);
          S.projects = S.projects.filter((x) => x.id !== p.id); renderSidebar(); refreshView();
        } }, 'Delete')))))),
    h('button', { class: 'btn sm', onclick: async () => { const n = await promptBox('New team', `Team name in ${w.name}`); if (!n) return; const { error } = await sb.from('teams').insert({ name: n, workspace_id: w.id, position: 99 }); if (error) return fail(error); await loadDirectory(); renderSidebar(); refreshView(); } }, icon('plus'), 'Add team')));

  el.replaceChildren(h('div', { class: 'page admin' },
    h('div', { class: 'page-head' }, h('h1', {}, 'Admin')),
    h('section', { class: 'card-box' }, h('h3', {}, 'People'),
      h('p', { class: 'muted' }, 'Only people on this list can sign in. Switching someone off keeps their history but stops their access. Only admins can delete tasks.'),
      h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, h('th', {}), h('th', {}, 'Name'), h('th', {}, 'Email'), h('th', {}, 'Admin'), h('th', {}, 'Active'), h('th', {}, 'Status'), h('th', {}))),
        h('tbody', {}, members.map(memberRow),
          h('tr', { class: 'new-row' }, h('td', {}), h('td', {}, nn), h('td', {}, ne), h('td', { class: 'c' }, na), h('td', {}), h('td', {}),
            h('td', {}, h('button', { class: 'btn primary sm', onclick: async () => {
              if (!nn.value.trim() || !ne.value.trim()) return toast('Name and email are both needed.', 'err');
              const { error } = await sb.from('members').insert({ full_name: nn.value.trim(), email: ne.value.trim().toLowerCase(), is_admin: na.checked });
              if (error) return fail(error); toast('Added. They can sign in now.'); await loadDirectory(); refreshView();
            } }, 'Add person'))))))),
    h('section', { class: 'card-box' }, h('h3', {}, 'Companies, teams and projects'), teamRows)));
}
async function privateMembersDialog(p) {
  const { data } = await sb.from('project_members').select('member_id').eq('project_id', p.id);
  const set = new Set((data || []).map((d) => d.member_id));
  modal(`Who can see “${p.name}”`, h('div', { class: 'checklist' }, activeMembers().filter((m) => !m.is_admin).map((m) => h('label', { class: 'toggle' },
    h('input', { type: 'checkbox', checked: set.has(m.id), onchange: async (e) => {
      if (e.target.checked) await sb.from('project_members').insert({ project_id: p.id, member_id: m.id });
      else await sb.from('project_members').delete().eq('project_id', p.id).eq('member_id', m.id);
    } }), m.full_name))), [{ label: 'Done', kind: 'primary', run: (c) => c() }]);
}

// ------------------------------------------------------------------ realtime
function subscribeRealtime() {
  let t = null;
  const bump = (payload) => {
    clearTimeout(t);
    t = setTimeout(() => {
      const r = parseRoute();
      if (r.parts[0] === 'project' || r.parts[0] === 'my-tasks' || r.parts[0] === 'home') routeKeepPane();
      if (r.task && payload?.table !== 'notifications' && !document.activeElement?.closest?.('.pane')) renderPane(r.task);
    }, 700);
  };
  sb.channel('board')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'task_projects' }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sections' }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, bump)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `member_id=eq.${S.me.id}` }, () => refreshUnread())
    .subscribe();
}

// keyboard: Esc closes the task pane
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && parseRoute().task && !document.querySelector('.modal-wrap') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) closeTask();
});

boot();
