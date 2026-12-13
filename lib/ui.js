'use strict';

function e(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(cents, locale, currency) {
  const amount = (cents || 0) / 100;
  const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: amount % 1 === 0 ? 0 : 2 }).format(amount);
  if (!cents) return locale === 'ar' ? 'مجاني' : 'Free';
  return locale === 'ar' ? `${num} ${currency === 'EGP' || !currency ? 'ج.م' : currency}` : `${currency || 'EGP'} ${num}`;
}

function num(n) { return new Intl.NumberFormat('en-US').format(n || 0); }

function fileSize(bytes) {
  const b = Number(bytes) || 0;
  return b < 1024 ? b + ' B' : b < 1024 * 1024 ? Math.round(b / 1024) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB';
}

function fmtDate(iso, locale) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

function fmtDateTime(iso, locale) {
  if (!iso) return '—';
  const d = new Date(iso);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
  chart: '<path d="M4 20V6"/><path d="M4 20h16"/><rect x="7" y="12" width="3" height="5" rx="1"/><rect x="12" y="8" width="3" height="9" rx="1"/><rect x="17" y="10" width="3" height="7" rx="1"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6 15h4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c1.3-3.6 4-5.5 7.5-5.5s6.2 1.9 7.5 5.5"/>',
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M2.5 20c1-3.2 3.4-5 6.5-5s5.5 1.8 6.5 5"/><path d="M16.5 6.2a3 3 0 0 1 0 5.6"/><path d="M17.5 15.4c2 .5 3.4 2 4 4.6"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.4-3 8-7.5 9.5C7.5 20 4.5 16.4 4.5 12V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  logout: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13A1.5 1.5 0 0 1 18.5 20H14"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.9.8-4.3 4.1 1.1 5.8L12 16.9l-5.3 2.7 1.1-5.8L3.5 9.7l5.9-.8z"/>',
  layers: '<path d="m12 3 8.5 4.5L12 12 3.5 7.5z"/><path d="m4.5 12.5 7.5 4 7.5-4"/><path d="m4.5 17 7.5 4 7.5-4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1 1-1.1 1.9"/><path d="M12 17h.01"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9.5h17M3.5 14.5h17"/><path d="M12 3c2.6 3 2.6 15 0 18M12 3c-2.6 3-2.6 15 0 18"/>',
  upload: '<path d="M12 20V9"/><path d="m7.5 13 4.5-4.5L16.5 13"/><path d="M5 4h14"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  edit: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="m14.5 5.5 4 4"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/>',
  arrow: '<path d="M5 12h13"/><path d="m13 6.5 5.5 5.5-5.5 5.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  tag: '<path d="M20 12.5 12.5 20a2 2 0 0 1-2.8 0L4 14.3V4h10.3l5.7 5.7a2 2 0 0 1 0 2.8z"/><circle cx="8.5" cy="8.5" r="1.4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'
};

function icon(name, cls) {
  const path = ICONS[name] || ICONS.spark;
  return `<svg class="icon ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

const ACCENTS = {
  plum: ['#3A2551', '#7B4FA8'],
  saffron: ['#B4651B', '#E8A33D'],
  mint: ['#0F5C4B', '#57C4A3'],
  coral: ['#8C2F2A', '#E4665B'],
  sky: ['#1D3F63', '#5C9BD1']
};

function accent(name) { return ACCENTS[name] || ACCENTS.plum; }

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0] || '').join('');
}

function avatar(name, opts) {
  const o = opts || {};
  const size = o.size || 36;
  const a = accent(o.accent || 'plum');
  return `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px;background:linear-gradient(140deg,${a[0]},${a[1]})">${e(initials(name))}</span>`;
}

function badge(status, t) {
  const map = {
    published: 'ok', active: 'ok', paid: 'ok', submitted: 'ok', completed: 'ok',
    draft: 'muted', archived: 'muted', pending: 'warn', review: 'warn', in_progress: 'warn',
    failed: 'bad', suspended: 'bad', refunded: 'muted'
  };
  const labels = {
    published: t('published'), active: t('active'), paid: t('paid'), draft: t('draft'),
    review: t('review'), archived: t('archived'), pending: t('pending'), completed: t('completed'),
    failed: t('failed_pay'), suspended: t('suspended'), refunded: t('refunded'), submitted: t('quiz_done'),
    in_progress: t('pending')
  };
  return `<span class="badge badge-${map[status] || 'muted'}">${e(labels[status] || status)}</span>`;
}

function ring(pct, opts) {
  const o = opts || {};
  const size = o.size || 76;
  const stroke = o.stroke || 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct || 0));
  const dash = (c * v) / 100;
  const tone = o.tone || '#3A2551';
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(58,37,81,.12)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${tone}" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${dash.toFixed(1)} ${(c - dash).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <span class="ring-label">${Math.round(v)}%</span>
  </div>`;
}

function bars(items, opts) {
  const o = opts || {};
  const h = o.height || 140;
  const max = Math.max(1, ...items.map((i) => i.value));
  const cols = items.map((it) => {
    const bh = Math.max(4, Math.round((it.value / max) * (h - 48)));
    return `<div class="chart-col">
      <span class="chart-val">${e(it.display !== undefined ? it.display : it.value)}</span>
      <div class="chart-bar" style="height:${bh}px;background:${it.color || 'linear-gradient(180deg,#5B3D7D,#2B1B3D)'}"></div>
      <span class="chart-lbl">${e(it.label)}</span>
    </div>`;
  }).join('');
  return `<div class="chart" style="height:${h}px">${cols}</div>`;
}

function progressBar(pct, tone) {
  const v = Math.max(0, Math.min(100, pct || 0));
  return `<div class="pbar"><span style="width:${v}%;background:${tone || 'linear-gradient(90deg,#3A2551,#7B4FA8)'}"></span></div>`;
}

function flash(msg, kind) {
  if (!msg) return '';
  return `<div class="toast toast-${kind || 'ok'}">${icon(kind === 'bad' ? 'help' : 'check')}<span>${e(msg)}</span></div>`;
}

const GLYPHS = {
  physics: '<circle cx="12" cy="12" r="2.1"/><ellipse cx="12" cy="12" rx="9.2" ry="4" transform="rotate(-60 12 12)"/><ellipse cx="12" cy="12" rx="9.2" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.2" ry="4"/>',
  chemistry: '<path d="M9.5 3h5"/><path d="M10.5 3v6.2L5.6 18a2.4 2.4 0 0 0 2.1 3.5h8.6a2.4 2.4 0 0 0 2.1-3.5l-4.9-8.8V3"/><path d="M8 14.5h8"/>',
  math: '<path d="M4 20h16"/><path d="M7 20 12 6l5 14"/><path d="M9.2 15h5.6"/>',
  english: '<path d="M4 5.5h16v10H10l-4.5 4v-4H4z"/><path d="M8 10.5h8"/><path d="M8 13h5"/>',
  programming: '<path d="m8.5 8-4 4 4 4"/><path d="m15.5 8 4 4-4 4"/><path d="m13.5 5.5-3 13"/>',
  arabic: '<path d="M4 19.5V7a3 3 0 0 1 3-3h13v15.5"/><path d="M7 19.5h13"/><path d="M8 8.5h8"/><path d="M8 12h5"/>',
  general: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>'
};

function courseGlyph(category, opts) {
  const o = opts || {};
  const size = o.size || 54;
  const path = GLYPHS[category] || GLYPHS.general;
  const tone = o.soft
    ? 'background:rgba(58,37,81,.08);border-color:rgba(58,37,81,.14);color:#3A2551'
    : 'background:rgba(255,255,255,.2);border-color:rgba(255,255,255,.34);color:#fff';
  return `<span class="glyph" style="width:${size}px;height:${size}px;${tone}">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

function brandMark(size) {
  const s = size || 34;
  return `<svg width="${s}" height="${s}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect x="1.5" y="1.5" width="37" height="37" rx="11" fill="url(#mg)"/>
    <path d="M11 27V15.5c0-1.2 1-2.1 2.1-1.9l5 1c1.2.2 1.8 1 1.8 2.2V27" stroke="#FBF7F0" stroke-width="2" stroke-linecap="round"/>
    <path d="M29 27V15.5c0-1.2-1-2.1-2.1-1.9l-5 1c-1.2.2-1.8 1-1.8 2.2V27" stroke="#F0C07A" stroke-width="2" stroke-linecap="round"/>
    <path d="M9.5 27h21" stroke="#FBF7F0" stroke-width="2" stroke-linecap="round"/>
    <defs><linearGradient id="mg" x1="0" y1="0" x2="40" y2="40">
      <stop stop-color="#3A2551"/><stop offset="1" stop-color="#7B4FA8"/></linearGradient></defs>
  </svg>`;
}

function head({ title, locale }) {
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  return `<!doctype html><html lang="${locale}" dir="${dir}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)} · دَرْس</title>
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="/styles.css">
<script src="/app.js" defer></script></head>`;
}

function localeSwitch(locale, path) {
  const other = locale === 'ar' ? 'en' : 'ar';
  const label = locale === 'ar' ? 'EN' : 'AR';
  return `<a class="locale-switch" href="/locale/${other}?next=${encodeURIComponent(path || '/')}" title="Language">${icon('globe')}<span>${label}</span></a>`;
}

function navFor(role) {
  if (role === 'teacher') {
    return [
      { group: 'teacher', items: [
        { href: '/teach', icon: 'home', key: 'nav_teach' },
        { href: '/teach/courses', icon: 'book', key: 'nav_teach_courses' },
        { href: '/teach/earnings', icon: 'money', key: 'nav_earnings' }
      ] },
      { group: 'account', items: [
        { href: '/app/profile', icon: 'user', key: 'nav_profile' },
        { href: '/', icon: 'globe', key: 'back_to_site' }
      ] }
    ];
  }
  if (role === 'admin') {
    return [
      { group: 'admin', items: [
        { href: '/admin', icon: 'chart', key: 'nav_admin' },
        { href: '/admin/users', icon: 'users', key: 'nav_users' },
        { href: '/admin/courses', icon: 'book', key: 'nav_admin_courses' },
        { href: '/admin/payments', icon: 'card', key: 'nav_payments' },
        { href: '/admin/activity', icon: 'layers', key: 'nav_activity' }
      ] },
      { group: 'account', items: [
        { href: '/app/profile', icon: 'user', key: 'nav_profile' },
        { href: '/', icon: 'globe', key: 'back_to_site' }
      ] }
    ];
  }
  return [
    { group: 'student', items: [
      { href: '/app', icon: 'home', key: 'nav_dashboard' },
      { href: '/app/courses', icon: 'book', key: 'nav_my_learning' },
      { href: '/app/grades', icon: 'chart', key: 'nav_grades' },
      { href: '/app/payments', icon: 'card', key: 'nav_payments' }
    ] },
    { group: 'account', items: [
      { href: '/app/profile', icon: 'user', key: 'nav_profile' },
      { href: '/', icon: 'globe', key: 'back_to_site' }
    ] }
  ];
}

function appLayout(ctx, { title, subtitle, active, body, actions, wide }) {
  const { user, locale, t, path, flashMsg, flashKind } = ctx;
  const groups = navFor(user.role);
  const navHtml = groups.map((g) => `<div class="nav-group">
      ${g.items.map((it) => `<a class="nav-item ${active === it.href ? 'is-active' : ''}" href="${it.href}">
        ${icon(it.icon)}<span>${e(t(it.key))}</span></a>`).join('')}
    </div>`).join('');
  const roleLabel = user.role === 'teacher' ? t('role_teacher') : user.role === 'admin' ? t('role_admin') : t('role_student');
  return `${head({ title, locale })}
<body class="app-body role-${user.role}">
<div class="shell">
  <aside class="sidebar">
    <a class="brand" href="/">${brandMark(36)}<span class="brand-text"><b>${e(t('brand'))}</b><i>${e(t('brand_tag'))}</i></span></a>
    <nav class="nav">${navHtml}</nav>
    <div class="side-foot">
      <a class="user-mini" href="/app/profile">
        ${avatar(user.name, { size: 38 })}
        <span class="um-text"><b>${e(user.name)}</b><i>${e(roleLabel)}</i></span>
      </a>
      <form method="post" action="/logout"><button class="icon-btn" title="${e(t('nav_logout'))}">${icon('logout')}</button></form>
    </div>
  </aside>
  <div class="main">
    <header class="topbar">
      <div class="topbar-title"><h1>${e(title)}</h1>${subtitle ? `<p>${e(subtitle)}</p>` : ''}</div>
      <div class="topbar-actions">${localeSwitch(locale, path)}${actions || ''}</div>
    </header>
    <main class="content ${wide ? 'content-wide' : ''}">${flash(flashMsg, flashKind)}${body}</main>
  </div>
</div>
</body></html>`;
}

function siteLayout(ctx, { title, active, body }) {
  const { user, locale, t, path } = ctx;
  const links = [
    { href: '/', key: 'nav_home' },
    { href: '/courses', key: 'nav_courses' },
    { href: '/#about', key: 'nav_about' }
  ];
  const dash = !user ? '' : user.role === 'teacher' ? '/teach' : user.role === 'admin' ? '/admin' : '/app';
  const authArea = user
    ? `<a class="btn btn-ghost" href="${dash}">${icon('home')}<span>${e(t('nav_dashboard'))}</span></a>`
    : `<a class="btn btn-ghost" href="/login">${e(t('nav_login'))}</a><a class="btn btn-primary" href="/register">${e(t('nav_register'))}</a>`;
  return `${head({ title, locale })}
<body class="site-body">
<header class="site-nav">
  <a class="brand" href="/">${brandMark(38)}<span class="brand-text"><b>${e(t('brand'))}</b><i>${e(t('brand_tag'))}</i></span></a>
  <nav class="site-links">${links.map((l) => `<a href="${l.href}" class="${active === l.href ? 'is-active' : ''}">${e(t(l.key))}</a>`).join('')}</nav>
  <div class="site-actions">${localeSwitch(locale, path)}${authArea}</div>
</header>
<main class="site-main">${flash(ctx.flashMsg, ctx.flashKind)}${body}</main>
<footer class="site-foot">
  <div class="foot-brand">${brandMark(26)}<span>${e(t('footer_note'))}</span></div>
  <div class="foot-links"><a href="/courses">${e(t('nav_courses'))}</a><a href="/login">${e(t('nav_login'))}</a><a href="/register">${e(t('nav_register'))}</a></div>
</footer>
</body></html>`;
}

function courseCard(course, ctx, opts) {
  const { locale, t } = ctx;
  const o = opts || {};
  const a = accent(course.accent);
  const title = locale === 'ar' ? course.title_ar : (course.title_en || course.title_ar);
  const summary = locale === 'ar' ? course.summary_ar : (course.summary_en || course.summary_ar);
  return `<a class="course-card" href="/courses/${e(course.slug)}">
    <div class="cover" style="--a1:${a[0]};--a2:${a[1]}">
      ${courseGlyph(course.category, { size: 56 })}
      <span class="cover-cat">${e(ctx.catLabel(course.category))}</span>
      ${o.progress !== undefined ? `<span class="cover-progress">${ring(o.progress, { size: 52, stroke: 5, tone: '#FBF7F0' })}</span>` : ''}
    </div>
    <div class="cc-body">
      <h3>${e(title)}</h3>
      <p class="cc-sum">${e(summary)}</p>
      <div class="cc-meta">
        <span>${icon('user')}${e(course.teacher_name)}</span>
        <span>${icon('play')}${num(course.lesson_count)} ${e(t('lessons_count'))}</span>
        ${course.hours ? `<span>${icon('clock')}${num(course.hours)} ${e(t('hours_count'))}</span>` : ''}
      </div>
      <div class="cc-foot">
        <span class="price">${money(course.price_cents, locale, course.currency)}</span>
        <span class="cc-cta">${e(o.cta || t('view'))} ${icon('arrow')}</span>
      </div>
    </div>
  </a>`;
}

function kpi(label, value, opts) {
  const o = opts || {};
  return `<div class="kpi ${o.tone ? 'kpi-' + o.tone : ''}">
    <div class="kpi-ico">${icon(o.icon || 'spark')}</div>
    <div><span class="kpi-label">${e(label)}</span><b class="kpi-value">${e(value)}</b>
    ${o.note ? `<span class="kpi-note">${e(o.note)}</span>` : ''}</div>
  </div>`;
}

function emptyState(text, iconName) {
  return `<div class="empty">${icon(iconName || 'spark')}<p>${e(text)}</p></div>`;
}

function pageHero(kicker, title, sub, extra) {
  return `<section class="page-hero">
    <div>${kicker ? `<span class="kicker">${e(kicker)}</span>` : ''}<h2>${e(title)}</h2>${sub ? `<p>${e(sub)}</p>` : ''}</div>
    ${extra ? `<div class="page-hero-extra">${extra}</div>` : ''}
  </section>`;
}

module.exports = {
  e, money, num, fileSize, fmtDate, fmtDateTime, icon, accent, avatar, initials, badge, ring, bars,
  progressBar, flash, brandMark, courseGlyph, appLayout, siteLayout, courseCard, kpi, emptyState, pageHero, localeSwitch
};
