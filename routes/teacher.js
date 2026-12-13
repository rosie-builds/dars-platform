'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { e, money, num, fileSize, icon, badge, ring, kpi, appLayout, progressBar, emptyState, fmtDate, fmtDateTime, avatar, bars, accent, pageHero, courseGlyph } = require('../lib/ui');
const data = require('../lib/data');
const { now } = require('../lib/db');
const { log } = require('../lib/auth');
const { activityText, monthLabel } = require('./student');

const UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads');
const CATEGORIES = ['physics', 'math', 'english', 'chemistry', 'programming', 'arabic'];
const LEVELS = ['beginner', 'intermediate', 'advanced'];

function ownedCourse(ctx, id) {
  const c = data.getCourse(id);
  if (!c) return null;
  if (ctx.user.role !== 'admin' && c.teacher_id !== ctx.user.id) return null;
  return c;
}

function slugify(title, id) {
  const base = String(title || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  return (base || 'course') + '-' + (id || crypto.randomBytes(3).toString('hex'));
}

function register(router) {
  // ---------- dashboard ----------
  router.get('/teach', (ctx) => {
    const { t, locale, user } = ctx;
    const stats = data.teacherStats(user.id);
    const courses = data.listCourses({ teacherId: user.id });
    const revenue = data.revenueByMonth(user.id);
    const chart = revenue.map((r) => ({ label: monthLabel(r.m, locale), value: Math.round(r.total / 100), display: num(Math.round(r.total / 100)) }));
    const recent = ctx.db.prepare(`SELECT e.*, u.name AS student_name, c.title_ar AS course_title FROM enrollments e
      JOIN users u ON u.id = e.student_id JOIN courses c ON c.id = e.course_id
      WHERE c.teacher_id = ? ORDER BY e.id DESC LIMIT 6`).all(user.id);
    const recentAttempts = ctx.db.prepare(`SELECT a.*, u.name AS student_name, q.title_ar AS quiz_title FROM attempts a
      JOIN users u ON u.id = a.student_id JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id
      WHERE c.teacher_id = ? AND a.status = 'submitted' ORDER BY a.id DESC LIMIT 5`).all(user.id);
    const body = `
${pageHero(t('teach_title'), locale === 'ar' ? 'كل حاجة عن كورساتك وطلابك في شاشة واحدة' : 'Everything about your courses and students',
      locale === 'ar' ? 'إيرادات، اشتراكات، ودرجات الطلاب.' : 'Revenue, enrollments and student grades.',
      `<a class="btn btn-primary btn-sm" href="/teach/course/new">${icon('plus')}${e(t('new_course'))}</a>`)}
<div class="grid grid-4" style="margin-bottom:22px">
  ${kpi(t('revenue'), money(stats.revenue, locale), { icon: 'money', note: `${num(stats.sales)} ${e(t('enrollments'))}` })}
  ${kpi(t('students'), num(stats.students), { icon: 'users', tone: 'mint' })}
  ${kpi(t('my_courses'), num(stats.courses), { icon: 'book', tone: 'accent' })}
  ${kpi(t('nav_lessons'), num(stats.lessons), { icon: 'play', tone: 'coral' })}
</div>
<div class="split">
  <div class="stack">
    <section class="card card-pad">
      <div class="row-between" style="margin-bottom:6px"><h3 style="font-size:16px">${e(t('revenue'))}</h3><span class="tiny muted">${e(locale === 'ar' ? 'آخر ٦ شهور (ج.م)' : 'Last 6 months (EGP)')}</span></div>
      ${chart.length ? bars(chart, { height: 150, showValue: true }) : emptyState(t('no_sales'), 'money')}
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('my_courses'))}</h3><a class="sub" href="/teach/courses">${e(t('view_all'))}</a></div>
      ${courses.length ? `<table class="table"><thead><tr><th>${e(t('nav_courses'))}</th><th>${e(t('students'))}</th><th>${e(t('price'))}</th><th>${e(t('status'))}</th><th></th></tr></thead><tbody>
        ${courses.slice(0, 5).map((c) => `<tr>
          <td><div class="td-main">${courseGlyph(c.category, { size: 30, soft: true })}<b>${e(locale === 'ar' ? c.title_ar : c.title_en)}</b></div>
            <div class="tiny muted">${num(c.lesson_count)} ${e(t('lessons_count'))} · ${num(c.quiz_count)} ${e(t('nav_quizzes'))}</div></td>
          <td>${num(c.student_count)}</td><td>${money(c.price_cents, locale, c.currency)}</td>
          <td>${badge(c.status, t)}</td>
          <td class="num"><a class="btn btn-soft btn-sm" href="/teach/course/${c.id}">${e(t('edit'))}</a></td></tr>`).join('')}
      </tbody></table>` : emptyState(t('no_data'), 'book')}
    </section>
  </div>
  <aside class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(locale === 'ar' ? 'آخر الاشتراكات' : 'Recent enrollments')}</h3></div>
      <div class="card-body" style="padding:8px 18px">
        <div class="timeline">${recent.length ? recent.map((r) => `<div class="tl-item">${avatar(r.student_name, { size: 30, accent: 'mint' })}
          <div class="tl-body"><b>${e(r.student_name)}</b><span>${e(r.course_title)} · ${e(fmtDate(r.created_at, locale))}</span></div></div>`).join('') : emptyState(t('no_data'), 'users')}</div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(locale === 'ar' ? 'آخر نتائج' : 'Latest quiz results')}</h3></div>
      <div class="card-body" style="padding:8px 18px">
        <div class="timeline">${recentAttempts.length ? recentAttempts.map((a) => { const pct = a.max_score ? Math.round((a.score / a.max_score) * 100) : 0; return `<div class="tl-item"><span class="tl-dot">${icon('help')}</span>
          <div class="tl-body"><b>${e(a.student_name)} · ${a.score}/${a.max_score}</b><span>${e(a.quiz_title)} · ${pct}%</span></div></div>`; }).join('') : emptyState(t('no_data'), 'help')}</div>
      </div>
    </section>
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('nav_teach'), subtitle: locale === 'ar' ? 'إدارة كورساتك' : 'Manage your courses', active: '/teach', body }));
  });

  router.get('/teach/courses', (ctx) => {
    const { t, locale, user } = ctx;
    const courses = data.listCourses({ teacherId: user.id });
    const body = `
${pageHero(t('my_courses'), locale === 'ar' ? 'كل كورساتك ومسوداتك' : 'All your courses and drafts', '',
      `<a class="btn btn-primary btn-sm" href="/teach/course/new">${icon('plus')}${e(t('new_course'))}</a>`)}
${courses.length ? `<div class="grid grid-3">${courses.map((c) => {
      const a = accent(c.accent);
      return `<div class="course-card">
        <div class="cover" style="--a1:${a[0]};--a2:${a[1]}">${courseGlyph(c.category, { size: 50 })}<span class="cover-cat">${badge(c.status, t)}</span></div>
        <div class="cc-body"><h3>${e(locale === 'ar' ? c.title_ar : c.title_en)}</h3>
          <div class="cc-meta"><span>${icon('play')}${num(c.lesson_count)} ${e(t('lessons_count'))}</span><span>${icon('users')}${num(c.student_count)}</span><span>${icon('help')}${num(c.quiz_count)}</span></div>
          <div class="cc-foot"><span class="price">${money(c.price_cents, locale, c.currency)}</span>
          <a class="cc-cta" href="/teach/course/${c.id}">${e(t('edit'))}${icon('arrow')}</a></div>
        </div></div>`;
    }).join('')}</div>` : emptyState(t('no_data'), 'book')}`;
    ctx.send(appLayout(ctx, { title: t('nav_teach_courses'), active: '/teach/courses', body }));
  });

  router.get('/teach/course/new', (ctx) => {
    const { t, locale } = ctx;
    const body = `
${pageHero(t('new_course'), locale === 'ar' ? 'ابدأ بكورس جديد واملا بياناته' : 'Start a new course', '')}
<form method="post" action="/teach/course" class="card card-pad" style="max-width:820px">
  <div class="form-row">
    <div class="field"><label>${e(t('course_title_ar'))}</label><input class="input" name="title_ar" required placeholder="فيزياء — الصف الثالث الثانوي"></div>
    <div class="field"><label>${e(t('course_title_en'))}</label><input class="input" name="title_en" placeholder="Physics — Grade 12"></div>
  </div>
  <div class="form-row">
    <div class="field"><label>${e(t('summary'))} (AR)</label><input class="input" name="summary_ar" placeholder="منهج كامل مع حل امتحانات"></div>
    <div class="field"><label>${e(t('summary'))} (EN)</label><input class="input" name="summary_en" placeholder="Full curriculum with exam practice"></div>
  </div>
  <div class="field"><label>${e(t('description'))}</label><textarea class="textarea" name="description_ar" placeholder="اكتب محتوى الكورس وأهدافه…"></textarea></div>
  <div class="form-row-3">
    <div class="field"><label>${e(t('category'))}</label><select class="select" name="category">${CATEGORIES.map((c) => `<option value="${c}">${e(ctx.catLabel(c))}</option>`).join('')}</select></div>
    <div class="field"><label>${e(t('level'))}</label><select class="select" name="level">${LEVELS.map((l) => `<option value="${l}">${e(t('level_' + l))}</option>`).join('')}</select></div>
    <div class="field"><label>${e(t('price_egp'))}</label><input class="input" type="number" min="0" step="1" name="price" value="450"></div>
  </div>
  <div class="form-row-3">
    <div class="field"><label>${e(locale === 'ar' ? 'لون الغلاف' : 'Cover color')}</label>
      <select class="select" name="accent">${Object.keys(require('../lib/ui').accent ? { plum: 1, saffron: 1, mint: 1, coral: 1, sky: 1 } : {}).map((x) => `<option value="${x}">${x}</option>`).join('')}</select></div>
    <div class="field"><label>${e(locale === 'ar' ? 'عدد الساعات' : 'Hours')}</label><input class="input" type="number" min="0" name="hours" value="12"></div>
  </div>
  <button class="btn btn-primary" type="submit">${icon('plus')}${e(t('create'))}</button>
</form>`;
    ctx.send(appLayout(ctx, { title: t('new_course'), active: '/teach/courses', body }));
  });

  router.post('/teach/course', (ctx) => {
    const b = ctx.body;
    const price = Math.max(0, Math.round(Number(b.price || 0) * 100));
    const slug = slugify(b.title_en || 'course') + '-' + crypto.randomBytes(2).toString('hex');
    const info = ctx.db.prepare(`INSERT INTO courses (teacher_id, slug, title_ar, title_en, summary_ar, summary_en, description_ar, description_en,
      category, level, price_cents, currency, status, accent, emoji, hours, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(ctx.user.id, slug, b.title_ar || 'كورس', b.title_en || '', b.summary_ar || '', b.summary_en || '', b.description_ar || '', b.description_en || '',
        CATEGORIES.includes(b.category) ? b.category : 'physics', LEVELS.includes(b.level) ? b.level : 'beginner', price, 'EGP', 'draft',
        b.accent || 'plum', b.emoji || '📘', Number(b.hours || 0), now());
    const id = Number(info.lastInsertRowid);
    log(ctx.db, ctx.user.id, 'course_create', b.title_ar);
    ctx.setFlash(ctx.t('course_created'), 'ok');
    ctx.redirect('/teach/course/' + id);
  });

  router.get('/teach/course/:id', (ctx) => {
    const { t, locale } = ctx;
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const lessons = data.lessonsOf(course.id);
    const quizzes = data.quizzesOf(course.id);
    const materials = data.materialsOf(course.id);
    const students = ctx.db.prepare(`SELECT e.*, u.name, u.email, u.id AS student_id,
        (SELECT COUNT(*) FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = e.course_id AND p.student_id = u.id) AS done_count,
        (SELECT MAX(CAST(a.score AS REAL)/NULLIF(a.max_score,0)*100) FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.course_id = e.course_id AND a.student_id = u.id AND a.status='submitted') AS best
      FROM enrollments e JOIN users u ON u.id = e.student_id WHERE e.course_id = ? ORDER BY e.id DESC`).all(course.id);
    const body = `
<div class="row-between" style="margin-bottom:18px">
  <div>
    <a class="small muted row" href="/teach/courses" style="gap:6px">${icon('arrow')}${e(t('nav_teach_courses'))}</a>
    <h2 style="font-size:24px;margin-top:6px">${e(locale === 'ar' ? course.title_ar : course.title_en)}</h2>
    <div class="row" style="gap:8px;margin-top:6px">${badge(course.status, t)}
      <span class="tiny muted">${num(course.lesson_count)} ${e(t('lessons_count'))} · ${num(course.student_count)} ${e(t('students'))} · ${money(course.price_cents, locale, course.currency)}</span></div>
  </div>
  <div class="row">
    <a class="btn btn-ghost btn-sm" href="/courses/${e(course.slug)}">${icon('globe')}${e(t('view'))}</a>
    <form method="post" action="/teach/course/${course.id}/publish"><button class="btn ${course.status === 'published' ? 'btn-soft' : 'btn-accent'} btn-sm">
      ${icon(course.status === 'published' ? 'help' : 'check')}${e(course.status === 'published' ? t('unpublish') : t('publish'))}</button></form>
  </div>
</div>

<div class="split">
  <div class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(t('nav_lessons'))}</h3><span class="sub">${num(lessons.length)}</span></div>
      <div>
        ${lessons.length ? lessons.map((l, i) => `<div class="curriculum-item">
          <span class="ci-idx">${num(i + 1)}</span>
          <span class="ci-t"><b>${e(l.title_ar)}</b><span>${num(l.duration_min)} ${e(t('minutes'))}${l.is_preview ? ' · ' + e(t('preview')) : ''}</span></span>
          <form method="post" action="/teach/lesson/${l.id}/delete" data-confirm="${e(locale === 'ar' ? 'تحذف الدرس؟' : 'Delete this lesson?')}">
            <button class="icon-btn" title="${e(t('delete'))}">${icon('trash')}</button></form>
        </div>`).join('') : `<div class="empty"><p>${e(t('no_lessons'))}</p></div>`}
      </div>
      <div class="card-body" style="border-top:1px solid var(--line);background:rgba(58,37,81,.02)">
        <form method="post" action="/teach/course/${course.id}/lesson">
          <b class="small" style="display:block;margin-bottom:10px">${e(t('add_lesson'))}</b>
          <div class="form-row">
            <div class="field"><label>${e(t('lesson_title_ar'))}</label><input class="input" name="title_ar" required></div>
            <div class="field"><label>${e(locale === 'ar' ? 'عنوان الدرس (إنجليزي)' : 'Lesson title (EN)')}</label><input class="input" name="title_en"></div>
          </div>
          <div class="field"><label>${e(t('lesson_content'))}</label><textarea class="textarea" name="content_ar" style="min-height:90px"></textarea></div>
          <div class="form-row-3">
            <div class="field"><label>${e(t('duration'))}</label><input class="input" type="number" min="0" name="duration_min" value="20"></div>
            <div class="field"><label>${e(t('video_url'))}</label><input class="input" name="video_url" placeholder="https://…"></div>
            <div class="field" style="justify-content:flex-end"><label class="check"><input type="checkbox" name="is_preview" value="1">${e(t('is_preview'))}</label></div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">${icon('plus')}${e(t('add_lesson'))}</button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h3>${e(t('materials'))}</h3><span class="sub">${num(materials.length)}</span></div>
      ${materials.length ? `<div style="padding:6px 18px">${materials.map((m) => `<div class="row-between" style="padding:10px 0;border-bottom:1px dashed var(--line)">
        <span class="row" style="gap:9px">${icon('file')}<span><b class="small">${e(m.title)}</b><span class="tiny muted" style="display:block">${e(m.filename)} · ${fileSize(m.size)}</span></span></span>
        <form method="post" action="/teach/material/${m.id}/delete"><button class="icon-btn">${icon('trash')}</button></form></div>`).join('')}</div>`
        : `<div class="empty" style="padding:18px"><p>${e(t('no_materials'))}</p></div>`}
      <div class="card-body" style="border-top:1px solid var(--line);background:rgba(58,37,81,.02)">
        <form method="post" action="/teach/course/${course.id}/material" enctype="multipart/form-data">
          <div class="form-row">
            <div class="field"><label>${e(t('file'))}</label>
              <label class="file-pick"><input type="file" name="file" required>
                <span class="btn btn-ghost btn-sm">${icon('upload')}${e(t('choose_file'))}</span>
                <span class="file-pick-name" data-file-name>${e(t('no_file'))}</span></label></div>
            <div class="field"><label>${e(locale === 'ar' ? 'عنوان الملف' : 'File title')}</label><input class="input" name="title" placeholder="${e(locale === 'ar' ? 'ملخص الوحدة الأولى' : 'Unit 1 summary')}"></div>
          </div>
          <button class="btn btn-ghost btn-sm" type="submit">${icon('upload')}${e(t('add_material'))}</button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h3>${e(t('nav_quizzes'))}</h3><span class="sub">${num(quizzes.length)}</span></div>
      ${quizzes.length ? quizzes.map((q) => `<div class="curriculum-item">
        <span class="ci-idx">${icon('help')}</span>
        <span class="ci-t"><b>${e(q.title_ar)}</b><span>${num(q.question_count)} ${e(t('questions'))} · ${e(t('pass_score'))} ${num(q.pass_score)}%</span></span>
        <a class="btn btn-soft btn-sm" href="/teach/quiz/${q.id}">${e(t('edit'))}</a></div>`).join('') : `<div class="empty"><p>${e(t('no_quizzes'))}</p></div>`}
      <div class="card-body" style="border-top:1px solid var(--line);background:rgba(58,37,81,.02)">
        <form method="post" action="/teach/course/${course.id}/quiz">
          <b class="small" style="display:block;margin-bottom:10px">${e(t('add_quiz'))}</b>
          <div class="form-row-3">
            <div class="field"><label>${e(t('quiz_title'))}</label><input class="input" name="title_ar" required placeholder="امتحان الوحدة الأولى"></div>
            <div class="field"><label>${e(t('pass_score'))}</label><input class="input" type="number" min="0" max="100" name="pass_score" value="60"></div>
            <div class="field"><label>${e(t('time_limit'))}</label><input class="input" type="number" min="0" name="time_limit_min" value="15"></div>
          </div>
          <button class="btn btn-primary btn-sm" type="submit">${icon('plus')}${e(t('add_quiz'))}</button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h3>${e(t('course_students'))}</h3><span class="sub">${num(students.length)}</span></div>
      ${students.length ? `<table class="table"><thead><tr><th>${e(t('student'))}</th><th>${e(t('progress'))}</th><th>${e(t('last_attempt'))}</th><th>${e(t('enrolled_at'))}</th></tr></thead><tbody>
        ${students.map((s) => { const pct = course.lesson_count ? Math.round((s.done_count / course.lesson_count) * 100) : 0; return `<tr>
          <td><div class="td-main">${avatar(s.name, { size: 30, accent: 'mint' })}<div><b>${e(s.name)}</b><div class="tiny muted">${e(s.email)}</div></div></div></td>
          <td style="min-width:130px">${progressBar(pct)}<span class="tiny muted">${pct}%</span></td>
          <td>${s.best != null ? `<b>${Math.round(s.best)}%</b>` : '<span class="muted">—</span>'}</td>
          <td class="small muted">${e(fmtDate(s.created_at, locale))}</td></tr>`; }).join('')}
      </tbody></table>` : emptyState(t('no_data'), 'users')}
    </section>
  </div>

  <aside class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(t('details'))}</h3></div>
      <div class="card-body">
        <form method="post" action="/teach/course/${course.id}/update">
          <div class="field"><label>${e(t('course_title_ar'))}</label><input class="input" name="title_ar" value="${e(course.title_ar)}" required></div>
          <div class="field"><label>${e(t('course_title_en'))}</label><input class="input" name="title_en" value="${e(course.title_en)}"></div>
          <div class="field"><label>${e(t('summary'))} (AR)</label><input class="input" name="summary_ar" value="${e(course.summary_ar)}"></div>
          <div class="field"><label>${e(t('description'))}</label><textarea class="textarea" name="description_ar">${e(course.description_ar)}</textarea></div>
          <div class="form-row">
            <div class="field"><label>${e(t('price_egp'))}</label><input class="input" type="number" min="0" name="price" value="${Math.round(course.price_cents / 100)}"></div>
            <div class="field"><label>${e(t('category'))}</label><select class="select" name="category">${CATEGORIES.map((c) => `<option value="${c}" ${course.category === c ? 'selected' : ''}>${e(ctx.catLabel(c))}</option>`).join('')}</select></div>
          </div>
          <div class="form-row">
            <div class="field"><label>${e(t('level'))}</label><select class="select" name="level">${LEVELS.map((l) => `<option value="${l}" ${course.level === l ? 'selected' : ''}>${e(t('level_' + l))}</option>`).join('')}</select></div>
            <div class="field"><label>${e(locale === 'ar' ? 'لون الغلاف' : 'Cover color')}</label><select class="select" name="accent">${['plum', 'saffron', 'mint', 'coral', 'sky'].map((x) => `<option value="${x}" ${course.accent === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          </div>
          <button class="btn btn-primary btn-block" type="submit">${icon('check')}${e(t('save'))}</button>
        </form>
      </div>
    </section>
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('course_editor'), active: '/teach/courses', body, wide: true }));
  });

  router.post('/teach/course/:id/update', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const b = ctx.body;
    ctx.db.prepare(`UPDATE courses SET title_ar=?, title_en=?, summary_ar=?, description_ar=?, category=?, level=?, price_cents=?, accent=? WHERE id=?`)
      .run(b.title_ar || course.title_ar, b.title_en || '', b.summary_ar || '', b.description_ar || '',
        CATEGORIES.includes(b.category) ? b.category : course.category,
        LEVELS.includes(b.level) ? b.level : course.level,
        Math.max(0, Math.round(Number(b.price || 0) * 100)), b.accent || course.accent, course.id);
    log(ctx.db, ctx.user.id, 'course_update', b.title_ar || course.title_ar);
    ctx.setFlash(ctx.t('saved_ok'), 'ok');
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/course/:id/publish', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const next = course.status === 'published' ? 'draft' : 'published';
    ctx.db.prepare('UPDATE courses SET status = ?, published_at = ? WHERE id = ?')
      .run(next, next === 'published' ? now() : course.published_at, course.id);
    log(ctx.db, ctx.user.id, next === 'published' ? 'course_publish' : 'course_unpublish', course.title_ar);
    ctx.setFlash(next === 'published' ? (ctx.locale === 'ar' ? 'تم نشر الكورس' : 'Course published') : (ctx.locale === 'ar' ? 'تم إلغاء النشر' : 'Course unpublished'), 'ok');
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/course/:id/lesson', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const b = ctx.body;
    const pos = ctx.db.prepare('SELECT COALESCE(MAX(position),0) + 1 AS p FROM lessons WHERE course_id = ?').get(course.id).p;
    ctx.db.prepare(`INSERT INTO lessons (course_id, position, title_ar, title_en, content_ar, content_en, video_url, duration_min, is_preview, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(course.id, pos, b.title_ar || 'درس', b.title_en || '', b.content_ar || '', b.content_en || '', b.video_url || '',
        Number(b.duration_min || 0), b.is_preview ? 1 : 0, now());
    log(ctx.db, ctx.user.id, 'lesson_create', b.title_ar || '');
    ctx.setFlash(ctx.locale === 'ar' ? 'تم إضافة الدرس' : 'Lesson added', 'ok');
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/lesson/:id/delete', (ctx) => {
    const lesson = ctx.db.prepare('SELECT * FROM lessons WHERE id = ?').get(ctx.params.id);
    if (!lesson) return ctx.redirect('/teach/courses');
    const course = ownedCourse(ctx, lesson.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    ctx.db.prepare('DELETE FROM lessons WHERE id = ?').run(lesson.id);
    log(ctx.db, ctx.user.id, 'lesson_delete', lesson.title_ar);
    ctx.setFlash(ctx.t('deleted_ok'), 'ok');
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/course/:id/material', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const file = (ctx.files || [])[0];
    if (!file) { ctx.setFlash(ctx.locale === 'ar' ? 'اختار ملف الأول' : 'Pick a file first', 'bad'); return ctx.redirect('/teach/course/' + course.id); }
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const ext = path.extname(file.filename) || '';
    const stored = crypto.randomBytes(8).toString('hex') + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, stored), file.data);
    const title = (ctx.body.title || '').trim() || file.filename.replace(ext, '');
    ctx.db.prepare('INSERT INTO materials (course_id, title, filename, stored_name, mime, size, created_at) VALUES (?,?,?,?,?,?,?)')
      .run(course.id, title, file.filename, stored, file.mime, file.data.length, now());
    log(ctx.db, ctx.user.id, 'material_upload', file.filename);
    ctx.setFlash(ctx.locale === 'ar' ? 'تم رفع الملف' : 'File uploaded', 'ok');
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/material/:id/delete', (ctx) => {
    const m = ctx.db.prepare('SELECT * FROM materials WHERE id = ?').get(ctx.params.id);
    if (!m) return ctx.redirect('/teach/courses');
    const course = ownedCourse(ctx, m.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    try { fs.unlinkSync(path.join(UPLOAD_DIR, m.stored_name)); } catch (err) { /* already gone */ }
    ctx.db.prepare('DELETE FROM materials WHERE id = ?').run(m.id);
    ctx.redirect('/teach/course/' + course.id);
  });

  router.post('/teach/course/:id/quiz', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    const b = ctx.body;
    const info = ctx.db.prepare('INSERT INTO quizzes (course_id, title_ar, pass_score, time_limit_min, status, created_at) VALUES (?,?,?,?,?,?)')
      .run(course.id, b.title_ar || 'امتحان', Number(b.pass_score || 60), Number(b.time_limit_min || 0), 'published', now());
    log(ctx.db, ctx.user.id, 'quiz_create', b.title_ar || '');
    ctx.redirect('/teach/quiz/' + Number(info.lastInsertRowid));
  });

  router.get('/teach/quiz/:id', (ctx) => {
    const { t, locale } = ctx;
    const quiz = ctx.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(ctx.params.id);
    if (!quiz) return ctx.redirect('/teach/courses');
    const course = ownedCourse(ctx, quiz.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    const qs = data.questionsOf(quiz.id);
    const attempts = ctx.db.prepare(`SELECT a.*, u.name FROM attempts a JOIN users u ON u.id = a.student_id
      WHERE a.quiz_id = ? AND a.status = 'submitted' ORDER BY a.id DESC LIMIT 8`).all(quiz.id);
    const body = `
<div class="row-between" style="margin-bottom:18px">
  <div><a class="small muted row" href="/teach/course/${course.id}" style="gap:6px">${icon('arrow')}${e(course.title_ar)}</a>
    <h2 style="font-size:24px;margin-top:6px">${e(quiz.title_ar)}</h2>
    <div class="row" style="gap:10px;margin-top:4px"><span class="badge badge-muted">${num(qs.length)} ${e(t('questions'))}</span>
    <span class="badge badge-muted">${e(t('pass_score'))} ${num(quiz.pass_score)}%</span>
    ${quiz.time_limit_min ? `<span class="badge badge-muted">${num(quiz.time_limit_min)} ${e(t('minutes'))}</span>` : ''}</div></div>
  <form method="post" action="/teach/quiz/${quiz.id}/delete" data-confirm="${e(locale === 'ar' ? 'تحذف الامتحان؟' : 'Delete this quiz?')}">
    <button class="btn btn-danger btn-sm">${icon('trash')}${e(t('delete'))}</button></form>
</div>
<div class="split">
  <div class="stack">
    ${qs.length ? qs.map((q, i) => {
      const opts = JSON.parse(q.options_json || '[]');
      return `<div class="card card-pad">
        <div class="row-between" style="align-items:flex-start">
          <div class="q-head" style="margin:0"><span class="q-idx">${num(i + 1)}</span><b>${e(q.text_ar)}</b></div>
          <form method="post" action="/teach/question/${q.id}/delete"><button class="icon-btn">${icon('trash')}</button></form>
        </div>
        <div style="margin-top:12px">${opts.map((o) => `<div class="opt ${String(o) === String(q.correct) ? 'is-correct' : ''}" style="cursor:default">
          ${icon(String(o) === String(q.correct) ? 'check' : 'spark')}<span>${e(o)}</span></div>`).join('')}
          ${!opts.length ? `<div class="opt is-correct" style="cursor:default">${icon('check')}<span>${e(q.correct)}</span></div>` : ''}
        </div>
        <div class="row tiny muted" style="margin-top:8px;gap:14px"><span>${e(t('points'))}: ${num(q.points)}</span>
        <span>${e(t('q_type'))}: ${e(t('type_' + q.type))}</span>${q.explanation_ar ? `<span>${e(q.explanation_ar)}</span>` : ''}</div>
      </div>`;
    }).join('') : `<div class="card">${emptyState(t('no_quizzes'), 'help')}</div>`}
  </div>
  <aside class="card card-pad">
    <h3 style="font-size:16px;margin-bottom:12px">${e(t('add_question'))}</h3>
    <form method="post" action="/teach/quiz/${quiz.id}/question">
      <div class="field"><label>${e(t('q_type'))}</label><select class="select" name="type" id="qtype">
        <option value="mcq">${e(t('type_mcq'))}</option><option value="truefalse">${e(t('type_truefalse'))}</option><option value="short">${e(t('type_short'))}</option></select></div>
      <div class="field"><label>${e(t('question_text'))}</label><textarea class="textarea" name="text_ar" required style="min-height:80px"></textarea></div>
      <div class="field"><label>${e(t('options'))}</label><textarea class="textarea" name="options" style="min-height:90px" placeholder="نيوتن&#10;أينشتاين&#10;جاليليو&#10;كبلر"></textarea></div>
      <div class="field"><label>${e(t('correct'))}</label><input class="input" name="correct" required placeholder="نيوتن"></div>
      <div class="form-row">
        <div class="field"><label>${e(t('points'))}</label><input class="input" type="number" min="1" name="points" value="1"></div>
        <div class="field"><label>${e(t('explanation'))}</label><input class="input" name="explanation_ar"></div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">${icon('plus')}${e(t('add_question'))}</button>
    </form>
    ${attempts.length ? `<div style="margin-top:18px;border-top:1px dashed var(--line);padding-top:12px">
      <b class="small">${e(locale === 'ar' ? 'نتائج الطلاب' : 'Student results')}</b>
      ${attempts.map((a) => `<div class="row-between tiny" style="padding:5px 0"><span>${e(a.name)}</span><b>${a.score}/${a.max_score}</b></div>`).join('')}
    </div>` : ''}
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('quiz'), active: '/teach/courses', body }));
  });

  router.post('/teach/quiz/:id/question', (ctx) => {
    const quiz = ctx.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(ctx.params.id);
    if (!quiz) return ctx.redirect('/teach/courses');
    const course = ownedCourse(ctx, quiz.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    const b = ctx.body;
    const type = ['mcq', 'truefalse', 'short'].includes(b.type) ? b.type : 'mcq';
    let options = (b.options || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (type === 'truefalse' && !options.length) options = [ctx.locale === 'ar' ? 'صح' : 'True', ctx.locale === 'ar' ? 'غلط' : 'False'];
    const pos = ctx.db.prepare('SELECT COALESCE(MAX(position),0) + 1 AS p FROM questions WHERE quiz_id = ?').get(quiz.id).p;
    ctx.db.prepare('INSERT INTO questions (quiz_id, position, type, text_ar, options_json, correct, points, explanation_ar) VALUES (?,?,?,?,?,?,?,?)')
      .run(quiz.id, pos, type, b.text_ar || '', JSON.stringify(options), b.correct || '', Number(b.points || 1), b.explanation_ar || '');
    log(ctx.db, ctx.user.id, 'question_create', b.text_ar || '');
    ctx.setFlash(ctx.locale === 'ar' ? 'تم إضافة السؤال' : 'Question added', 'ok');
    ctx.redirect('/teach/quiz/' + quiz.id);
  });

  router.post('/teach/question/:id/delete', (ctx) => {
    const q = ctx.db.prepare('SELECT * FROM questions WHERE id = ?').get(ctx.params.id);
    if (!q) return ctx.redirect('/teach/courses');
    const quiz = ctx.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(q.quiz_id);
    const course = ownedCourse(ctx, quiz.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    ctx.db.prepare('DELETE FROM questions WHERE id = ?').run(q.id);
    log(ctx.db, ctx.user.id, 'question_delete', q.text_ar);
    ctx.redirect('/teach/quiz/' + quiz.id);
  });

  router.post('/teach/quiz/:id/delete', (ctx) => {
    const quiz = ctx.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(ctx.params.id);
    if (!quiz) return ctx.redirect('/teach/courses');
    const course = ownedCourse(ctx, quiz.course_id);
    if (!course) return ctx.redirect('/teach/courses');
    ctx.db.prepare('DELETE FROM quizzes WHERE id = ?').run(quiz.id);
    ctx.redirect('/teach/course/' + course.id);
  });

  router.get('/teach/course/:id/students', (ctx) => {
    const course = ownedCourse(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/teach/courses');
    ctx.redirect('/teach/course/' + course.id);
  });

  // ---------- earnings ----------
  router.get('/teach/earnings', (ctx) => {
    const { t, locale, user } = ctx;
    const rows = ctx.db.prepare(`SELECT p.*, c.title_ar, u.name AS student_name FROM payments p
      JOIN courses c ON c.id = p.course_id JOIN users u ON u.id = p.student_id
      WHERE c.teacher_id = ? AND p.status = 'paid' ORDER BY p.id DESC`).all(user.id);
    const gross = rows.reduce((a, r) => a + r.amount_cents, 0);
    const fee = Math.round(gross * 0.15);
    const net = gross - fee;
    const byCourse = {};
    rows.forEach((r) => { byCourse[r.title_ar] = (byCourse[r.title_ar] || 0) + r.amount_cents; });
    const chart = Object.entries(byCourse).map(([k, v]) => ({ label: k.length > 10 ? k.slice(0, 10) + '…' : k, value: Math.round(v / 100), display: num(Math.round(v / 100)) }));
    const body = `
${pageHero(t('earnings_title'), locale === 'ar' ? 'صافي أرباحك من الكورسات' : 'Your net course revenue', t('earnings_sub'))}
<div class="grid grid-3" style="margin-bottom:20px">
  ${kpi(t('gross'), money(gross, locale), { icon: 'money' })}
  ${kpi(t('platform_fee'), money(fee, locale), { icon: 'chart', tone: 'coral', note: t('platform_fee_note') })}
  ${kpi(t('net'), money(net, locale), { icon: 'check', tone: 'mint' })}
</div>
<div class="split">
  <section class="card">
    <div class="card-head"><h3>${e(t('all_payments'))}</h3></div>
    ${rows.length ? `<table class="table"><thead><tr><th>${e(t('student'))}</th><th>${e(t('nav_courses'))}</th><th>${e(t('amount'))}</th><th>${e(t('date'))}</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${e(r.student_name)}</b></td><td class="small">${e(r.title_ar)}</td>
      <td><b>${money(r.amount_cents, locale, r.currency)}</b></td><td class="small muted">${e(fmtDate(r.paid_at || r.created_at, locale))}</td></tr>`).join('')}
    </tbody></table>` : emptyState(t('no_sales'), 'money')}
  </section>
  <aside class="card card-pad">
    <h3 style="font-size:16px;margin-bottom:10px">${e(locale === 'ar' ? 'إيراد كل كورس (ج.م)' : 'Revenue per course (EGP)')}</h3>
    ${chart.length ? bars(chart, { height: 160, showValue: true }) : emptyState(t('no_sales'), 'chart')}
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('earnings_title'), active: '/teach/earnings', body }));
  });
}

module.exports = { register };
