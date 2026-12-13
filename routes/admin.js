'use strict';
const { e, money, num, icon, badge, kpi, appLayout, emptyState, fmtDate, fmtDateTime, avatar, bars, pageHero, ring, courseGlyph } = require('../lib/ui');
const data = require('../lib/data');
const { log } = require('../lib/auth');
const { now } = require('../lib/db');
const { activityText, monthLabel } = require('./student');

function register(router) {
  router.get('/admin', (ctx) => {
    const { t, locale } = ctx;
    const s = data.adminStats();
    const revenue = data.revenueByMonth();
    const chart = revenue.map((r) => ({ label: monthLabel(r.m, locale), value: Math.round(r.total / 100), display: num(Math.round(r.total / 100)) }));
    const top = data.topCourses(5);
    const latest = ctx.db.prepare(`SELECT p.*, u.name AS student_name, c.title_ar FROM payments p
      JOIN users u ON u.id = p.student_id LEFT JOIN courses c ON c.id = p.course_id ORDER BY p.id DESC LIMIT 6`).all();
    const activity = data.recentActivity(8);
    const body = `
${pageHero(t('admin_title'), locale === 'ar' ? 'صورة كاملة عن المنصة' : 'The whole platform at a glance',
      locale === 'ar' ? 'مستخدمين، كورسات، ومدفوعات.' : 'Users, courses and payments.')}
<div class="grid grid-4" style="margin-bottom:22px">
  ${kpi(t('total_revenue'), money(s.revenue, locale), { icon: 'money', note: `${num(s.payments)} ${e(locale === 'ar' ? 'عملية دفع' : 'payments')}` })}
  ${kpi(t('all_users'), num(s.users), { icon: 'users', note: `${num(s.students)} ${e(t('students'))} · ${num(s.teachers)} ${e(t('teachers'))}` })}
  ${kpi(t('nav_admin_courses'), num(s.courses), { icon: 'book', tone: 'accent', note: `${num(s.published)} ${e(t('published'))}` })}
  ${kpi(t('enrollments'), num(s.enrolls), { icon: 'check', tone: 'mint', note: `${num(s.attempts)} ${e(locale === 'ar' ? 'امتحان مسلَّم' : 'quiz submissions')}` })}
</div>
<div class="split">
  <div class="stack">
    <section class="card card-pad">
      <div class="row-between" style="margin-bottom:8px"><h3 style="font-size:16px">${e(t('total_revenue'))}</h3>
        <span class="tiny muted">${e(locale === 'ar' ? 'آخر ٦ شهور (ج.م)' : 'Last 6 months (EGP)')}</span></div>
      ${chart.length ? bars(chart, { height: 160, showValue: true }) : emptyState(t('no_data'), 'chart')}
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('top_courses'))}</h3><a class="sub" href="/admin/courses">${e(t('view_all'))}</a></div>
      ${top.length ? `<table class="table"><thead><tr><th>${e(t('nav_courses'))}</th><th>${e(t('instructor'))}</th><th>${e(t('enrollments'))}</th><th>${e(t('price'))}</th></tr></thead><tbody>
        ${top.map((c) => `<tr><td><div class="td-main">${courseGlyph(c.category, { size: 30, soft: true })}<b>${e(locale === 'ar' ? c.title_ar : c.title_en)}</b></div></td>
        <td class="small">${e(c.teacher_name)}</td><td><b>${num(c.student_count)}</b></td><td>${money(c.price_cents, locale, c.currency)}</td></tr>`).join('')}
      </tbody></table>` : emptyState(t('no_data'), 'book')}
    </section>
  </div>
  <aside class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(t('latest_payments'))}</h3></div>
      <div class="card-body" style="padding:8px 18px">
        <div class="timeline">${latest.length ? latest.map((p) => `<div class="tl-item"><span class="tl-dot">${icon('card')}</span>
          <div class="tl-body"><b>${e(p.student_name)} · ${money(p.amount_cents, locale, p.currency)}</b>
          <span>${e(p.title_ar || '—')} · ${e(fmtDate(p.created_at, locale))}</span></div>
          <span style="margin-inline-start:auto">${badge(p.status, t)}</span></div>`).join('') : emptyState(t('no_data'), 'card')}</div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('nav_activity'))}</h3></div>
      <div class="card-body" style="padding:8px 18px">
        <div class="timeline">${activity.map((a) => `<div class="tl-item"><span class="tl-dot">${icon('spark')}</span>
          <div class="tl-body"><b>${e(activityText(a.action, locale))}</b><span>${e(a.actor_name || '—')} · ${e(fmtDateTime(a.created_at, locale))}</span></div></div>`).join('')}</div>
      </div>
    </section>
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('nav_admin'), subtitle: t('admin_title'), active: '/admin', body }));
  });

  router.get('/admin/users', (ctx) => {
    const { t, locale } = ctx;
    const role = ctx.query.get('role') || 'all';
    const rows = ctx.db.prepare(`SELECT u.*,
        (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) AS enroll_count,
        (SELECT COUNT(*) FROM courses c WHERE c.teacher_id = u.id) AS course_count
      FROM users u ${role !== 'all' ? 'WHERE u.role = ?' : ''} ORDER BY u.id`).all(...(role !== 'all' ? [role] : []));
    const body = `
${pageHero(t('all_users'), locale === 'ar' ? 'كل حسابات المنصة' : 'Every account on the platform', '')}
<div class="row" style="margin-bottom:16px">
  ${['all', 'student', 'teacher', 'admin'].map((r) => `<a class="pill ${role === r ? 'is-active' : ''}" href="/admin/users?role=${r}">${e(r === 'all' ? (locale === 'ar' ? 'الكل' : 'All') : t('role_' + r))}</a>`).join('')}
</div>
<section class="card">
  <table class="table"><thead><tr><th>${e(t('name'))}</th><th>${e(t('email'))}</th><th>${e(t('role'))}</th><th>${e(t('status'))}</th><th>${e(t('joined'))}</th><th>${e(t('actions'))}</th></tr></thead><tbody>
  ${rows.map((u) => `<tr>
    <td><div class="td-main">${avatar(u.name, { size: 32 })}<div><b>${e(u.name)}</b>
      <div class="tiny muted">${u.role === 'student' ? num(u.enroll_count) + ' ' + e(t('enrollments')) : u.role === 'teacher' ? num(u.course_count) + ' ' + e(t('nav_courses')) : ''}</div></div></div></td>
    <td class="small muted">${e(u.email)}</td>
    <td>${badge(u.role === 'admin' ? 'published' : u.role === 'teacher' ? 'review' : 'muted', t).replace('>' + e(t('published')), '>' + e(t('role_' + u.role)))}</td>
    <td>${badge(u.status, t)}</td>
    <td class="small muted">${e(fmtDate(u.created_at, locale))}</td>
    <td><div class="row" style="gap:6px">
      <form method="post" action="/admin/user/${u.id}/role" class="row" style="gap:6px">
        <select class="select" name="role" style="height:34px;width:auto;font-size:12.5px">
          ${['student', 'teacher', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${e(t('role_' + r))}</option>`).join('')}
        </select>
        <button class="btn btn-soft btn-sm">${e(t('change_role'))}</button>
      </form>
      <form method="post" action="/admin/user/${u.id}/status">
        <input type="hidden" name="status" value="${u.status === 'active' ? 'suspended' : 'active'}">
        <button class="btn ${u.status === 'active' ? 'btn-danger' : 'btn-ghost'} btn-sm">${e(u.status === 'active' ? t('suspend') : t('activate'))}</button>
      </form>
    </div></td></tr>`).join('')}
  </tbody></table>
</section>`;
    ctx.send(appLayout(ctx, { title: t('all_users'), active: '/admin/users', body, wide: true }));
  });

  router.post('/admin/user/:id/role', (ctx) => {
    const u = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.params.id);
    const role = ['student', 'teacher', 'admin'].includes(ctx.body.role) ? ctx.body.role : null;
    if (!u || !role) return ctx.redirect('/admin/users');
    ctx.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, u.id);
    log(ctx.db, ctx.user.id, 'role_change', `${u.email} → ${role}`);
    ctx.setFlash(ctx.t('saved_ok'), 'ok');
    ctx.redirect('/admin/users');
  });

  router.post('/admin/user/:id/status', (ctx) => {
    const u = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.params.id);
    if (!u || u.id === ctx.user.id) return ctx.redirect('/admin/users');
    const status = ctx.body.status === 'suspended' ? 'suspended' : 'active';
    ctx.db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, u.id);
    log(ctx.db, ctx.user.id, 'user_status', `${u.email} → ${status}`);
    ctx.setFlash(ctx.t('saved_ok'), 'ok');
    ctx.redirect('/admin/users');
  });

  router.get('/admin/courses', (ctx) => {
    const { t, locale } = ctx;
    const rows = data.listCourses({});
    const body = `
${pageHero(t('nav_admin_courses'), locale === 'ar' ? 'كل الكورسات على المنصة' : 'Every course on the platform', '')}
<section class="card">
  <table class="table"><thead><tr><th>${e(t('nav_courses'))}</th><th>${e(t('instructor'))}</th><th>${e(t('students'))}</th><th>${e(t('price'))}</th><th>${e(t('status'))}</th><th>${e(t('actions'))}</th></tr></thead><tbody>
  ${rows.map((c) => `<tr>
    <td><div class="td-main">${courseGlyph(c.category, { size: 30, soft: true })}<div><b>${e(locale === 'ar' ? c.title_ar : c.title_en)}</b>
      <div class="tiny muted">${num(c.lesson_count)} ${e(t('lessons_count'))} · ${e(ctx.catLabel(c.category))}</div></div></div></td>
    <td class="small">${e(c.teacher_name)}</td><td>${num(c.student_count)}</td><td>${money(c.price_cents, locale, c.currency)}</td>
    <td>${badge(c.status, t)}</td>
    <td><div class="row" style="gap:6px">
      <a class="btn btn-soft btn-sm" href="/courses/${e(c.slug)}">${e(t('view'))}</a>
      <form method="post" action="/admin/course/${c.id}/status">
        <input type="hidden" name="status" value="${c.status === 'published' ? 'draft' : 'published'}">
        <button class="btn btn-ghost btn-sm">${e(c.status === 'published' ? t('unpublish') : t('publish'))}</button>
      </form></div></td></tr>`).join('')}
  </tbody></table>
</section>`;
    ctx.send(appLayout(ctx, { title: t('nav_admin_courses'), active: '/admin/courses', body, wide: true }));
  });

  router.post('/admin/course/:id/status', (ctx) => {
    const c = ctx.db.prepare('SELECT * FROM courses WHERE id = ?').get(ctx.params.id);
    if (!c) return ctx.redirect('/admin/courses');
    const status = ctx.body.status === 'published' ? 'published' : 'draft';
    ctx.db.prepare('UPDATE courses SET status = ?, published_at = ? WHERE id = ?')
      .run(status, status === 'published' ? now() : c.published_at, c.id);
    log(ctx.db, ctx.user.id, 'course_status', `${c.title_ar} → ${status}`);
    ctx.setFlash(ctx.t('saved_ok'), 'ok');
    ctx.redirect('/admin/courses');
  });

  router.get('/admin/payments', (ctx) => {
    const { t, locale } = ctx;
    const rows = ctx.db.prepare(`SELECT p.*, u.name AS student_name, c.title_ar, t.name AS teacher_name FROM payments p
      JOIN users u ON u.id = p.student_id LEFT JOIN courses c ON c.id = p.course_id LEFT JOIN users t ON t.id = c.teacher_id
      ORDER BY p.id DESC`).all();
    const paid = rows.filter((r) => r.status === 'paid');
    const total = paid.reduce((a, r) => a + r.amount_cents, 0);
    const body = `
${pageHero(t('all_payments'), locale === 'ar' ? 'كل المدفوعات على المنصة' : 'Every payment on the platform', '')}
<div class="grid grid-3" style="margin-bottom:20px">
  ${kpi(t('total_revenue'), money(total, locale), { icon: 'money' })}
  ${kpi(t('paid'), num(paid.length), { icon: 'check', tone: 'mint' })}
  ${kpi(t('platform_fee'), money(Math.round(total * 0.15), locale), { icon: 'chart', tone: 'accent', note: t('platform_fee_note') })}
</div>
<section class="card">
  <table class="table"><thead><tr><th>#</th><th>${e(t('student'))}</th><th>${e(t('nav_courses'))}</th><th>${e(t('instructor'))}</th><th>${e(t('amount'))}</th><th>${e(t('method'))}</th><th>${e(t('status'))}</th><th>${e(t('date'))}</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td class="mono tiny">${r.id}</td><td><b>${e(r.student_name)}</b></td><td class="small">${e(r.title_ar || '—')}</td>
    <td class="small muted">${e(r.teacher_name || '—')}</td><td><b>${money(r.amount_cents, locale, r.currency)}</b></td>
    <td class="small">${e(t(require('../lib/payments').methodLabelKey(r.method)))}</td><td>${badge(r.status, t)}</td>
    <td class="small muted">${e(fmtDate(r.created_at, locale))}</td></tr>`).join('')}
  </tbody></table>
</section>`;
    ctx.send(appLayout(ctx, { title: t('all_payments'), active: '/admin/payments', body, wide: true }));
  });

  router.get('/admin/activity', (ctx) => {
    const { t, locale } = ctx;
    const rows = data.recentActivity(60);
    const body = `
${pageHero(t('nav_activity'), locale === 'ar' ? 'كل حركة على المنصة' : 'Every action on the platform', '')}
<section class="card"><div class="card-body"><div class="timeline">
  ${rows.map((a) => `<div class="tl-item"><span class="tl-dot">${icon('spark')}</span>
    <div class="tl-body"><b>${e(activityText(a.action, locale))}</b><span>${e(a.meta || '')}</span></div>
    <span class="tiny muted" style="margin-inline-start:auto">${e(a.actor_name || '—')} · ${e(fmtDateTime(a.created_at, locale))}</span></div>`).join('')}
</div></div></section>`;
    ctx.send(appLayout(ctx, { title: t('nav_activity'), active: '/admin/activity', body }));
  });
}

module.exports = { register };
