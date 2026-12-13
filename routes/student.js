'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { e, money, num, fileSize, icon, badge, ring, kpi, appLayout, progressBar, emptyState, fmtDate, fmtDateTime, avatar, accent, courseGlyph } = require('../lib/ui');
const data = require('../lib/data');
const { now } = require('../lib/db');
const { log } = require('../lib/auth');
const payments = require('../lib/payments');

function homeFor(user) { return user.role === 'teacher' ? '/teach' : user.role === 'admin' ? '/admin' : '/app'; }

function requireStudent(ctx) {
  if (ctx.user.role !== 'student') { ctx.redirect(homeFor(ctx.user)); return false; }
  return true;
}

function courseAccess(ctx, courseId) {
  const course = data.getCourse(courseId);
  if (!course) return { course: null, access: false };
  if (ctx.user.role === 'admin') return { course, access: true };
  if (ctx.user.id === course.teacher_id) return { course, access: true };
  const en = data.enrollmentOf(ctx.user.id, course.id);
  return { course, access: !!(en && en.status !== 'pending'), enrollment: en };
}

function register(router) {
  router.get('/app', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const stats = data.studentStats(user.id);
    const enrolls = data.enrollmentsOf(user.id);
    const active = enrolls.filter((x) => x.status !== 'pending');
    const withProgress = active.map((c) => ({ ...c, pct: c.lesson_count ? Math.round((c.done_count / c.lesson_count) * 100) : 0 }));
    const attempts = ctx.db.prepare(`SELECT a.*, q.title_ar, q.title_en, q.pass_score, c.title_ar AS course_title, c.slug, c.id AS course_id
      FROM attempts a JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id
      WHERE a.student_id = ? AND a.status = 'submitted' ORDER BY a.submitted_at DESC LIMIT 5`).all(user.id);
    const openQuizzes = ctx.db.prepare(`SELECT q.*, c.title_ar AS course_title, c.id AS course_id,
        (SELECT COUNT(*) FROM questions x WHERE x.quiz_id = q.id) AS question_count,
        (SELECT COUNT(*) FROM attempts a WHERE a.quiz_id = q.id AND a.student_id = ?) AS my_attempts
      FROM quizzes q JOIN courses c ON c.id = q.course_id JOIN enrollments en ON en.course_id = c.id AND en.student_id = ?
      WHERE en.status != 'pending' AND q.status = 'published' ORDER BY q.id DESC LIMIT 4`).all(user.id, user.id);
    const activity = data.recentActivity(6, user.id);

    const body = `
${require('../lib/ui').pageHero(fmtDate(new Date().toISOString(), locale), t('dashboard_hello') + '، ' + user.name.split(' ')[0],
      locale === 'ar' ? 'دي نظرة سريعة على تقدّمك النهارده — كل كورس ودرس وامتحان في مكان واحد.' : "Here's where you are today — every course, lesson and quiz in one place.",
      `<a class="btn btn-ghost btn-sm" href="/courses">${icon('search')}${e(t('nav_courses'))}</a>`)}
<div class="grid grid-4" style="margin-bottom:22px">
  ${kpi(t('enrolled_courses'), num(stats.courses), { icon: 'book' })}
  ${kpi(t('completed_lessons'), num(stats.lessonsDone), { icon: 'check', tone: 'mint' })}
  ${kpi(t('avg_score'), stats.avg + '%', { icon: 'chart', tone: 'accent' })}
  ${kpi(t('nav_quizzes'), num(stats.attempts), { icon: 'help', tone: 'coral' })}
</div>
<div class="split">
  <div class="stack">
    <section>
      <div class="section-title"><h2>${e(t('continue_learning'))}</h2><a href="/app/courses">${e(t('view_all'))}</a></div>
      ${withProgress.length ? `<div class="grid grid-2">${withProgress.slice(0, 4).map((c) => {
        const a = accent(c.accent);
        return `<a class="course-card" href="/app/course/${c.id}">
          <div class="cover" style="--a1:${a[0]};--a2:${a[1]}">
            ${courseGlyph(c.category, { size: 50 })}
            <span class="cover-progress">${ring(c.pct, { size: 52, stroke: 5, tone: '#FBF7F0' })}</span>
          </div>
          <div class="cc-body"><h3>${e(locale === 'ar' ? c.title_ar : (c.title_en || c.title_ar))}</h3>
            <div class="cc-meta"><span>${icon('user')}${e(c.teacher_name)}</span><span>${icon('play')}${num(c.done_count)}/${num(c.lesson_count)}</span></div>
            <div class="cc-foot">${progressBar(c.pct)}<span class="cc-cta">${e(t('continue_learning'))}${icon('arrow')}</span></div>
          </div></a>`;
      }).join('')}</div>` : emptyState(t('no_courses_yet'), 'book')}
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('grades_title'))}</h3><a class="sub" href="/app/grades">${e(t('view_all'))}</a></div>
      ${attempts.length ? `<table class="table"><thead><tr><th>${e(t('quiz'))}</th><th>${e(t('score'))}</th><th>${e(t('date'))}</th><th></th></tr></thead><tbody>
        ${attempts.map((a) => {
          const pct = a.max_score ? Math.round((a.score / a.max_score) * 100) : 0;
          return `<tr><td><div class="td-main"><b>${e(locale === 'ar' ? a.title_ar : (a.title_en || a.title_ar))}</b></div>
            <div class="tiny muted">${e(a.course_title)}</div></td>
            <td><span class="row" style="gap:8px">${ring(pct, { size: 34, stroke: 4, tone: pct >= a.pass_score ? '#57C4A3' : '#E4665B' })}<span class="small">${a.score}/${a.max_score}</span></span></td>
            <td class="small muted">${e(fmtDate(a.submitted_at, locale))}</td>
            <td class="num"><a class="btn btn-soft btn-sm" href="/app/attempt/${a.id}">${e(t('review_answers'))}</a></td></tr>`;
        }).join('')}</tbody></table>` : emptyState(t('no_grades'), 'chart')}
    </section>
  </div>
  <aside class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(t('upcoming_quiz'))}</h3></div>
      <div class="card-body" style="padding:14px 18px">
        ${openQuizzes.length ? openQuizzes.map((q) => `<div class="row" style="justify-content:space-between;padding:10px 0;border-bottom:1px dashed var(--line)">
          <div style="min-width:0"><b class="small" style="display:block">${e(locale === 'ar' ? q.title_ar : (q.title_en || q.title_ar))}</b>
          <span class="tiny muted">${e(q.course_title)} · ${num(q.question_count)} ${e(t('questions'))}</span></div>
          <a class="btn ${q.my_attempts ? 'btn-ghost' : 'btn-accent'} btn-sm" href="/app/quiz/${q.id}">${q.my_attempts ? e(t('retake')) : e(t('take_quiz'))}</a>
        </div>`).join('') : emptyState(t('no_data'), 'help')}
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('recent_activity'))}</h3></div>
      <div class="card-body" style="padding:8px 18px">
        <div class="timeline">${activity.length ? activity.map((a) => `<div class="tl-item"><span class="tl-dot">${icon(a.action.includes('quiz') || a.action.includes('attempt') ? 'help' : a.action.includes('enroll') ? 'book' : 'check')}</span>
          <div class="tl-body"><b>${e(activityText(a.action, locale))}</b><span>${e(fmtDateTime(a.created_at, locale))}</span></div></div>`).join('') : emptyState(t('no_data'), 'spark')}</div>
      </div>
    </section>
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('nav_dashboard'), subtitle: t('my_progress'), active: '/app', body }));
  });

  router.get('/app/courses', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const enrolls = data.enrollmentsOf(user.id).map((c) => ({ ...c, pct: c.lesson_count ? Math.round((c.done_count / c.lesson_count) * 100) : 0 }));
    const body = `
${require('../lib/ui').pageHero(t('my_learning'), locale === 'ar' ? 'كل كورس مشترك فيه' : 'Everything you are enrolled in',
  locale === 'ar' ? 'كمّل من الدرس اللي وقفت عنده.' : 'Continue from the lesson you stopped at.')}
${enrolls.length ? `<div class="grid grid-3">${enrolls.map((c) => {
      const a = accent(c.accent);
      const pending = c.status === 'pending';
      return `<a class="course-card" href="${pending ? '/app/payments' : '/app/course/' + c.id}">
        <div class="cover" style="--a1:${a[0]};--a2:${a[1]}">${courseGlyph(c.category, { size: 50 })}
        <span class="cover-cat">${badge(c.status, t)}</span>
        ${!pending ? `<span class="cover-progress">${ring(c.pct, { size: 52, stroke: 5, tone: '#FBF7F0' })}</span>` : ''}</div>
        <div class="cc-body"><h3>${e(locale === 'ar' ? c.title_ar : (c.title_en || c.title_ar))}</h3>
          <div class="cc-meta"><span>${icon('user')}${e(c.teacher_name)}</span><span>${icon('play')}${num(c.done_count)}/${num(c.lesson_count)}</span></div>
          <div class="cc-foot">${progressBar(c.pct)}<span class="cc-cta">${pending ? e(t('pending')) : e(t('continue_learning'))}${icon('arrow')}</span></div>
        </div></a>`;
    }).join('')}</div>` : emptyState(t('no_courses_yet'), 'book')}`;
    ctx.send(appLayout(ctx, { title: t('nav_my_learning'), active: '/app/courses', body }));
  });

  router.get('/app/course/:id', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const { course, access } = courseAccess(ctx, ctx.params.id);
    if (!course) return ctx.redirect('/app/courses');
    if (!access) { ctx.setFlash(t('forbidden_enroll'), 'bad'); return ctx.redirect('/courses/' + course.slug); }
    const lessons = data.lessonsOf(course.id);
    const quizzes = data.quizzesOf(course.id);
    const materials = data.materialsOf(course.id);
    const done = new Set(ctx.db.prepare('SELECT lesson_id FROM progress WHERE student_id = ? AND course_id = ?').all(user.id, course.id).map((r) => r.lesson_id));
    const requested = Number(ctx.query.get('lesson') || 0);
    const current = lessons.find((l) => l.id === requested) || lessons.find((l) => !done.has(l.id)) || lessons[0];
    const prog = data.courseProgress(user.id, course.id);
    const idx = current ? lessons.findIndex((l) => l.id === current.id) : -1;
    const quizByLesson = (id) => quizzes.filter((q) => q.lesson_id === id);
    const attemptsByQuiz = {};
    ctx.db.prepare(`SELECT quiz_id, MAX(CAST(score AS REAL)/NULLIF(max_score,0)*100) AS best, COUNT(*) AS n FROM attempts
      WHERE student_id = ? AND status = 'submitted' GROUP BY quiz_id`).all(user.id).forEach((r) => { attemptsByQuiz[r.quiz_id] = r; });

    const body = `
<div class="row-between" style="margin-bottom:16px">
  <div>
    <a class="small muted row" href="/app/courses" style="gap:6px">${icon('arrow')}${e(t('nav_my_learning'))}</a>
    <h2 style="font-size:22px;margin-top:6px">${e(locale === 'ar' ? course.title_ar : (course.title_en || course.title_ar))}</h2>
    <p class="small muted" style="margin:2px 0 0">${e(course.teacher_name)}</p>
  </div>
  <div class="row" style="gap:14px">
    ${ring(prog.pct, { size: 62, stroke: 7 })}
    <div><b class="small">${e(t('your_progress'))}</b><div class="tiny muted">${num(prog.done)} ${e(t('of'))} ${num(prog.total)} ${e(t('lessons_count'))}</div></div>
  </div>
</div>
<div class="learn">
  <aside class="lesson-nav">
    <div class="lesson-nav-head"><b>${e(t('curriculum'))}</b><span>${num(lessons.length)} ${e(t('lessons_count'))} · ${num(quizzes.length)} ${e(t('quiz_one'))}</span></div>
    ${lessons.map((l, i) => `<a class="ln-item ${done.has(l.id) ? 'is-done' : ''} ${current && l.id === current.id ? 'is-active' : ''}" href="/app/course/${course.id}?lesson=${l.id}">
      <span class="ln-state">${done.has(l.id) ? icon('check') : num(i + 1)}</span>
      <span class="ln-t">${e(locale === 'ar' ? l.title_ar : (l.title_en || l.title_ar))}</span>
    </a>${quizByLesson(l.id).map((q) => `<a class="ln-item" href="/app/quiz/${q.id}" style="padding-inline-start:34px">
      <span class="ln-state">${icon('help')}</span><span class="ln-t">${e(locale === 'ar' ? q.title_ar : (q.title_en || q.title_ar))}</span>
      ${attemptsByQuiz[q.id] ? `<span class="badge badge-ok">${Math.round(attemptsByQuiz[q.id].best)}%</span>` : ''}</a>`).join('')}`).join('')}
    ${quizzes.filter((q) => !q.lesson_id).map((q) => `<a class="ln-item" href="/app/quiz/${q.id}"><span class="ln-state">${icon('help')}</span>
      <span class="ln-t">${e(locale === 'ar' ? q.title_ar : (q.title_en || q.title_ar))}</span>
      ${attemptsByQuiz[q.id] ? `<span class="badge badge-ok">${Math.round(attemptsByQuiz[q.id].best)}%</span>` : ''}</a>`).join('')}
  </aside>
  <section class="lesson-main">
    ${current ? `<div class="lesson-head">
      <div class="tiny muted">${e(t('nav_lessons'))} ${num(idx + 1)} / ${num(lessons.length)}</div>
      <h2>${e(locale === 'ar' ? current.title_ar : (current.title_en || current.title_ar))}</h2>
      <div class="meta">
        ${current.duration_min ? `<span class="row" style="gap:5px">${icon('clock')}${num(current.duration_min)} ${e(t('minutes'))}</span>` : ''}
        ${done.has(current.id) ? `<span class="badge badge-ok">${icon('check')}${e(t('completed_mark'))}</span>` : ''}
        ${current.video_url ? `<a href="${e(current.video_url)}" target="_blank" rel="noopener" class="row" style="gap:5px">${icon('play')}${e(locale === 'ar' ? 'فتح الفيديو' : 'Open video')}</a>` : ''}
      </div></div>
    <div class="lesson-body">
      <div class="video-frame"><div class="video-play">${icon('play')}</div></div>
      <div class="prose">${e(locale === 'ar' ? current.content_ar : (current.content_en || current.content_ar))}</div>
    </div>
    <div class="lesson-foot">
      <div class="row">
        ${idx > 0 ? `<a class="btn btn-ghost btn-sm" href="/app/course/${course.id}?lesson=${lessons[idx - 1].id}">${e(t('prev_lesson'))}</a>` : ''}
        ${idx < lessons.length - 1 ? `<a class="btn btn-ghost btn-sm" href="/app/course/${course.id}?lesson=${lessons[idx + 1].id}">${e(t('next_lesson'))}</a>` : ''}
      </div>
      ${done.has(current.id)
        ? `<span class="badge badge-ok">${icon('check')}${e(t('completed_mark'))}</span>`
        : `<form method="post" action="/app/lesson/${current.id}/complete"><button class="btn btn-primary btn-sm">${icon('check')}${e(t('mark_complete'))}</button></form>`}
    </div>` : `<div class="empty"><p>${e(t('no_lessons'))}</p></div>`}
    ${materials.length ? `<div class="card-head" style="border-top:1px solid var(--line)"><h3>${e(t('materials'))}</h3><span class="sub">${num(materials.length)}</span></div>
      <div style="padding:8px 18px 18px">
      ${materials.map((m) => `<div class="row-between" style="padding:10px 0;border-bottom:1px dashed var(--line)">
        <span class="row" style="gap:9px">${icon('file')}<span><b class="small">${e(m.title)}</b><span class="tiny muted" style="display:block">${e(m.filename)} · ${fileSize(m.size)}</span></span></span>
        <a class="btn btn-soft btn-sm" href="/files/${m.id}">${icon('download')}${e(t('download'))}</a></div>`).join('')}
      </div>` : ''}
  </section>
</div>`;
    ctx.send(appLayout(ctx, { title: t('nav_lessons'), active: '/app/courses', body, wide: true }));
  });

  router.post('/app/lesson/:id/complete', (ctx) => {
    if (!requireStudent(ctx)) return;
    const lesson = ctx.db.prepare('SELECT * FROM lessons WHERE id = ?').get(ctx.params.id);
    if (!lesson) return ctx.redirect('/app/courses');
    const { access } = courseAccess(ctx, lesson.course_id);
    if (!access) return ctx.redirect('/courses');
    ctx.db.prepare('INSERT OR IGNORE INTO progress (student_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)')
      .run(ctx.user.id, lesson.course_id, lesson.id, now());
    log(ctx.db, ctx.user.id, 'lesson_complete', lesson.title_ar);
    const lessons = data.lessonsOf(lesson.course_id);
    const i = lessons.findIndex((l) => l.id === lesson.id);
    const next = lessons[i + 1];
    ctx.redirect(`/app/course/${lesson.course_id}?lesson=${next ? next.id : lesson.id}`);
  });

  router.get('/app/quiz/:id', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const quiz = ctx.db.prepare('SELECT q.*, c.title_ar AS course_title, c.slug, c.id AS course_id FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ?').get(ctx.params.id);
    if (!quiz) return ctx.redirect('/app/courses');
    const { access } = courseAccess(ctx, quiz.course_id);
    if (!access) { ctx.setFlash(t('forbidden_enroll'), 'bad'); return ctx.redirect('/courses/' + quiz.slug); }
    const qs = data.questionsOf(quiz.id);
    const attempts = ctx.db.prepare("SELECT * FROM attempts WHERE quiz_id = ? AND student_id = ? AND status = 'submitted' ORDER BY id DESC").all(quiz.id, user.id);
    const inProgress = ctx.db.prepare("SELECT * FROM attempts WHERE quiz_id = ? AND student_id = ? AND status = 'in_progress' ORDER BY id DESC").get(quiz.id, user.id);
    const best = attempts.reduce((m, a) => Math.max(m, a.max_score ? Math.round((a.score / a.max_score) * 100) : 0), 0);
    const body = `
<div class="quiz-shell stack">
  <div class="card card-pad">
    <div class="row-between">
      <div>
        <span class="tiny muted">${e(quiz.course_title)}</span>
        <h2 style="font-size:24px;margin:4px 0 6px">${e(locale === 'ar' ? quiz.title_ar : (quiz.title_en || quiz.title_ar))}</h2>
        <div class="row small muted" style="gap:16px">
          <span class="row" style="gap:6px">${icon('help')}${num(qs.length)} ${e(t('questions'))}</span>
          <span class="row" style="gap:6px">${icon('check')}${e(t('pass_score'))}: ${num(quiz.pass_score)}%</span>
          ${quiz.time_limit_min ? `<span class="row" style="gap:6px">${icon('clock')}${num(quiz.time_limit_min)} ${e(t('minutes'))}</span>` : ''}
          ${attempts.length ? `<span class="row" style="gap:6px">${icon('chart')}${e(t('best_score'))}: ${best}%</span>` : ''}
        </div>
      </div>
      ${ring(best, { size: 70, stroke: 8, tone: best >= quiz.pass_score ? '#57C4A3' : '#7B4FA8' })}
    </div>
    <div style="margin-top:20px" class="row">
      ${inProgress ? `<a class="btn btn-accent" href="/app/attempt/${inProgress.id}">${e(locale === 'ar' ? 'كمّل الامتحان' : 'Continue attempt')}</a>` : ''}
      <form method="post" action="/app/quiz/${quiz.id}/start"><button class="btn ${attempts.length ? 'btn-ghost' : 'btn-accent'}" type="submit">
        ${attempts.length ? e(t('try_again')) : e(t('take_quiz'))}</button></form>
      <a class="btn btn-ghost" href="/app/course/${quiz.course_id}">${e(t('back_to_course'))}</a>
    </div>
  </div>
  ${attempts.length ? `<div class="card"><div class="card-head"><h3>${e(locale === 'ar' ? 'محاولاتي' : 'My attempts')}</h3></div>
    <table class="table"><thead><tr><th>${e(t('date'))}</th><th>${e(t('score'))}</th><th>${e(t('status'))}</th><th></th></tr></thead><tbody>
    ${attempts.map((a) => { const pct = a.max_score ? Math.round((a.score / a.max_score) * 100) : 0; return `<tr>
      <td class="small">${e(fmtDateTime(a.submitted_at, locale))}</td>
      <td><b>${a.score}/${a.max_score}</b> <span class="tiny muted">(${pct}%)</span></td>
      <td><span class="badge ${pct >= quiz.pass_score ? 'badge-ok' : 'badge-bad'}">${pct >= quiz.pass_score ? e(t('passed')) : e(t('failed'))}</span></td>
      <td class="num"><a class="btn btn-soft btn-sm" href="/app/attempt/${a.id}">${e(t('review_answers'))}</a></td></tr>`; }).join('')}
    </tbody></table></div>` : ''}
</div>`;
    ctx.send(appLayout(ctx, { title: t('quiz'), active: '/app/courses', body }));
  });

  router.post('/app/quiz/:id/start', (ctx) => {
    if (!requireStudent(ctx)) return;
    const quiz = ctx.db.prepare('SELECT * FROM quizzes WHERE id = ?').get(ctx.params.id);
    if (!quiz) return ctx.redirect('/app/courses');
    const { access } = courseAccess(ctx, quiz.course_id);
    if (!access) return ctx.redirect('/courses');
    const existing = ctx.db.prepare("SELECT * FROM attempts WHERE quiz_id = ? AND student_id = ? AND status = 'in_progress' ORDER BY id DESC").get(quiz.id, ctx.user.id);
    if (existing) return ctx.redirect('/app/attempt/' + existing.id);
    const max = ctx.db.prepare('SELECT COALESCE(SUM(points),0) AS s FROM questions WHERE quiz_id = ?').get(quiz.id).s;
    const info = ctx.db.prepare("INSERT INTO attempts (quiz_id, student_id, started_at, max_score, status) VALUES (?,?,?,?,'in_progress')")
      .run(quiz.id, ctx.user.id, now(), max);
    log(ctx.db, ctx.user.id, 'quiz_start', quiz.title_ar);
    ctx.redirect('/app/attempt/' + Number(info.lastInsertRowid));
  });

  router.get('/app/attempt/:id', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const attempt = ctx.db.prepare('SELECT * FROM attempts WHERE id = ? AND student_id = ?').get(ctx.params.id, user.id);
    if (!attempt) return ctx.redirect('/app/courses');
    const quiz = ctx.db.prepare('SELECT q.*, c.title_ar AS course_title, c.id AS course_id FROM quizzes q JOIN courses c ON c.id = q.course_id WHERE q.id = ?').get(attempt.quiz_id);
    const qs = data.questionsOf(quiz.id);
    const answers = {};
    ctx.db.prepare('SELECT * FROM answers WHERE attempt_id = ?').all(attempt.id).forEach((a) => { answers[a.question_id] = a; });

    if (attempt.status === 'submitted') {
      const pct = attempt.max_score ? Math.round((attempt.score / attempt.max_score) * 100) : 0;
      const passed = pct >= quiz.pass_score;
      const body = `
<div class="quiz-shell stack">
  <div class="card result-hero">
    ${ring(pct, { size: 130, stroke: 11, tone: passed ? '#57C4A3' : '#E4665B' })}
    <div class="result-score" style="margin-top:10px">${attempt.score} / ${attempt.max_score}</div>
    <p class="muted small" style="margin:6px 0 0">${e(locale === 'ar' ? quiz.title_ar : (quiz.title_en || quiz.title_ar))} · ${e(quiz.course_title)}</p>
    <span class="result-badge" style="background:${passed ? 'rgba(87,196,163,.18);color:#0F5C4B' : 'rgba(228,102,91,.14);color:#9B322B'}">${passed ? e(t('passed')) : e(t('failed'))}</span>
    <div class="row" style="justify-content:center;margin-top:20px">
      <a class="btn btn-ghost" href="/app/course/${quiz.course_id}">${e(t('back_to_course'))}</a>
      <form method="post" action="/app/quiz/${quiz.id}/start"><button class="btn btn-accent">${e(t('try_again'))}</button></form>
    </div>
  </div>
  <div class="card"><div class="card-head"><h3>${e(t('review_answers'))}</h3><span class="sub">${e(fmtDateTime(attempt.submitted_at, locale))}</span></div>
  <div class="card-body stack">
    ${qs.map((q, i) => {
      const a = answers[q.id] || { given: '', is_correct: 0, points: 0 };
      const opts = JSON.parse(q.options_json || '[]');
      return `<div class="q-card" style="box-shadow:none">
        <div class="q-head"><span class="q-idx">${num(i + 1)}</span><b>${e(locale === 'ar' ? q.text_ar : (q.text_en || q.text_ar))}</b>
          <span class="badge ${a.is_correct ? 'badge-ok' : 'badge-bad'}">${a.points}/${q.points}</span></div>
        ${opts.length ? opts.map((o) => {
          const isCorrect = String(o) === String(q.correct);
          const isGiven = String(o) === String(a.given);
          return `<div class="opt ${isCorrect ? 'is-correct' : isGiven ? 'is-wrong' : ''}">${icon(isCorrect ? 'check' : isGiven ? 'help' : 'spark')}<span>${e(o)}</span>
            ${isGiven ? `<span class="tiny muted" style="margin-inline-start:auto">${e(t('your_answer'))}</span>` : ''}</div>`;
        }).join('') : `<div class="opt ${a.is_correct ? 'is-correct' : 'is-wrong'}"><span>${e(t('your_answer'))}: <b>${e(a.given || '—')}</b></span>
          <span class="tiny muted" style="margin-inline-start:auto">${e(t('correct_answer'))}: ${e(q.correct)}</span></div>`}
        ${q.explanation_ar ? `<p class="small muted" style="margin:8px 0 0">${e(locale === 'ar' ? q.explanation_ar : (q.explanation_en || q.explanation_ar))}</p>` : ''}
      </div>`;
    }).join('')}
  </div></div>
</div>`;
      return ctx.send(appLayout(ctx, { title: t('attempt_result'), active: '/app/grades', body }));
    }

    const body = `
<div class="quiz-shell stack">
  <div class="card card-pad row-between">
    <div>
      <span class="tiny muted">${e(quiz.course_title)}</span>
      <h2 style="font-size:22px;margin:2px 0 0">${e(locale === 'ar' ? quiz.title_ar : (quiz.title_en || quiz.title_ar))}</h2>
      <p class="small muted" style="margin:2px 0 0">${num(qs.length)} ${e(t('questions'))} · ${e(t('pass_score'))} ${num(quiz.pass_score)}%</p>
    </div>
    ${quiz.time_limit_min ? `<span class="quiz-timer">${icon('clock')}<span data-time-left="${quiz.time_limit_min * 60}" data-time-up="${e(locale === 'ar' ? 'انتهى الوقت' : 'Time up')}">${num(quiz.time_limit_min)}:00</span></span>` : ''}
  </div>
  <form method="post" action="/app/attempt/${attempt.id}/submit" class="stack">
    ${qs.map((q, i) => {
      const opts = JSON.parse(q.options_json || '[]');
      return `<div class="q-card">
        <div class="q-head"><span class="q-idx">${num(i + 1)}</span>
          <b>${e(locale === 'ar' ? q.text_ar : (q.text_en || q.text_ar))}</b>
          <span class="tiny muted" style="margin-inline-start:auto">${num(q.points)} ${e(t('points'))}</span></div>
        ${opts.length ? opts.map((o, oi) => `<label class="opt"><input type="radio" name="q_${q.id}" value="${e(o)}" id="q${q.id}_${oi}"><span>${e(o)}</span></label>`).join('')
          : `<input class="input" name="q_${q.id}" placeholder="${e(t('your_answer'))}" autocomplete="off">`}
      </div>`;
    }).join('')}
    <div class="row-between">
      <a class="btn btn-ghost" href="/app/course/${quiz.course_id}">${e(t('back_to_course'))}</a>
      <button class="btn btn-accent" type="submit">${icon('check')}${e(t('submit_answers'))}</button>
    </div>
  </form>
</div>`;
    ctx.send(appLayout(ctx, { title: t('quiz'), active: '/app/courses', body }));
  });

  router.post('/app/attempt/:id/submit', (ctx) => {
    if (!requireStudent(ctx)) return;
    const attempt = ctx.db.prepare('SELECT * FROM attempts WHERE id = ? AND student_id = ?').get(ctx.params.id, ctx.user.id);
    if (!attempt || attempt.status === 'submitted') return ctx.redirect('/app/attempt/' + ctx.params.id);
    const qs = data.questionsOf(attempt.quiz_id);
    const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    let score = 0, max = 0;
    const ins = ctx.db.prepare('INSERT INTO answers (attempt_id, question_id, given, is_correct, points) VALUES (?,?,?,?,?)');
    for (const q of qs) {
      const given = ctx.body['q_' + q.id] || '';
      const accepted = String(q.correct).split('|').map(norm);
      const ok = accepted.includes(norm(given)) ? 1 : 0;
      max += q.points;
      if (ok) score += q.points;
      ins.run(attempt.id, q.id, String(given), ok, ok ? q.points : 0);
    }
    const started = new Date(attempt.started_at).getTime();
    const dur = Math.max(1, Math.round((Date.now() - started) / 1000));
    ctx.db.prepare("UPDATE attempts SET status = 'submitted', submitted_at = ?, score = ?, max_score = ?, duration_sec = ? WHERE id = ?")
      .run(now(), score, max, dur, attempt.id);
    const quiz = ctx.db.prepare('SELECT title_ar FROM quizzes WHERE id = ?').get(attempt.quiz_id);
    log(ctx.db, ctx.user.id, 'quiz_submit', `${quiz.title_ar}: ${score}/${max}`);
    ctx.redirect('/app/attempt/' + attempt.id);
  });

  router.get('/app/grades', (ctx) => {
    if (!requireStudent(ctx)) return;
    const { t, locale, user } = ctx;
    const rows = ctx.db.prepare(`SELECT a.*, q.title_ar, q.title_en, q.pass_score, c.title_ar AS course_title, c.accent, c.id AS course_id
      FROM attempts a JOIN quizzes q ON q.id = a.quiz_id JOIN courses c ON c.id = q.course_id
      WHERE a.student_id = ? AND a.status = 'submitted' ORDER BY a.submitted_at DESC`).all(user.id);
    const pcts = rows.map((r) => (r.max_score ? Math.round((r.score / r.max_score) * 100) : 0));
    const avg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
    const byCourse = {};
    rows.forEach((r) => { (byCourse[r.course_title] = byCourse[r.course_title] || []).push(r.max_score ? Math.round((r.score / r.max_score) * 100) : 0); });
    const chart = Object.entries(byCourse).slice(0, 6).map(([k, v]) => {
      const m = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
      return { label: k.length > 12 ? k.slice(0, 12) + '…' : k, value: m, display: m + '%' };
    });
    const body = `
${require('../lib/ui').pageHero(t('grades_title'), locale === 'ar' ? 'كل امتحان ونتيجته' : 'Every quiz and how you did', t('grades_sub'))}
<div class="grid grid-3" style="margin-bottom:20px">
  ${kpi(t('avg_score'), avg + '%', { icon: 'chart' })}
  ${kpi(t('nav_quizzes'), num(rows.length), { icon: 'help', tone: 'accent' })}
  ${kpi(t('passed'), num(pcts.filter((p, i) => p >= rows[i].pass_score).length), { icon: 'check', tone: 'mint' })}
</div>
<div class="split">
  <section class="card">
    <div class="card-head"><h3>${e(t('grades_title'))}</h3></div>
    ${rows.length ? `<table class="table"><thead><tr><th>${e(t('quiz'))}</th><th>${e(t('score'))}</th><th>${e(t('status'))}</th><th>${e(t('date'))}</th><th></th></tr></thead><tbody>
      ${rows.map((r) => { const pct = r.max_score ? Math.round((r.score / r.max_score) * 100) : 0; return `<tr>
        <td><div class="td-main"><b>${e(locale === 'ar' ? r.title_ar : (r.title_en || r.title_ar))}</b></div><div class="tiny muted">${e(r.course_title)}</div></td>
        <td><div class="row" style="gap:8px">${ring(pct, { size: 34, stroke: 4, tone: pct >= r.pass_score ? '#57C4A3' : '#E4665B' })}<b class="small">${r.score}/${r.max_score}</b></div></td>
        <td><span class="badge ${pct >= r.pass_score ? 'badge-ok' : 'badge-bad'}">${pct >= r.pass_score ? e(t('passed')) : e(t('failed'))}</span></td>
        <td class="small muted">${e(fmtDate(r.submitted_at, locale))}</td>
        <td class="num"><a class="btn btn-soft btn-sm" href="/app/attempt/${r.id}">${e(t('review_answers'))}</a></td></tr>`; }).join('')}
    </tbody></table>` : emptyState(t('no_grades'), 'chart')}
  </section>
  <aside class="card card-pad">
    <h3 style="font-size:16px;margin-bottom:4px">${e(locale === 'ar' ? 'متوسطك في كل كورس' : 'Average per course')}</h3>
    <p class="tiny muted" style="margin:0 0 12px">${e(locale === 'ar' ? 'من 100%' : 'out of 100%')}</p>
    ${chart.length ? require('../lib/ui').bars(chart, { height: 150, showValue: true }) : emptyState(t('no_data'), 'chart')}
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('grades_title'), active: '/app/grades', body }));
  });

  router.get('/app/payments', (ctx) => {
    const { t, locale, user } = ctx;
    const rows = ctx.db.prepare(`SELECT p.*, c.title_ar, c.title_en, c.slug FROM payments p LEFT JOIN courses c ON c.id = p.course_id
      WHERE p.student_id = ? ORDER BY p.id DESC`).all(user.id);
    const total = rows.filter((r) => r.status === 'paid').reduce((a, r) => a + r.amount_cents, 0);
    const body = `
${require('../lib/ui').pageHero(t('payments_title'), locale === 'ar' ? 'كل العمليات على حسابك' : 'Every transaction on your account', t('payments_sub'))}
<div class="grid grid-3" style="margin-bottom:20px">
  ${kpi(t('total'), money(total, locale), { icon: 'money' })}
  ${kpi(t('paid'), num(rows.filter((r) => r.status === 'paid').length), { icon: 'check', tone: 'mint' })}
  ${kpi(t('pending'), num(rows.filter((r) => r.status === 'pending').length), { icon: 'clock', tone: 'accent' })}
</div>
<section class="card">
  <div class="card-head"><h3>${e(t('all_payments'))}</h3></div>
  ${rows.length ? `<table class="table"><thead><tr><th>${e(t('nav_courses'))}</th><th>${e(t('amount'))}</th><th>${e(t('method'))}</th><th>${e(t('reference'))}</th><th>${e(t('status'))}</th><th>${e(t('date'))}</th><th></th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${e(locale === 'ar' ? (r.title_ar || '—') : (r.title_en || r.title_ar || '—'))}</b></td>
      <td><b>${money(r.amount_cents, locale, r.currency)}</b></td>
      <td class="small">${e(t(payments.methodLabelKey(r.method)))}</td>
      <td class="mono tiny">${e(r.provider_ref)}</td>
      <td>${badge(r.status, t)}</td>
      <td class="small muted">${e(fmtDate(r.created_at, locale))}</td>
      <td class="num">${r.status === 'pending' ? `<a class="btn btn-accent btn-sm" href="/checkout/${r.id}">${e(t('pay_now'))}</a>` : ''}</td></tr>`).join('')}
  </tbody></table>` : emptyState(t('no_payments'), 'card')}
</section>`;
    ctx.send(appLayout(ctx, { title: t('payments_title'), active: '/app/payments', body }));
  });

  router.get('/checkout/:id', (ctx) => {
    if (!ctx.user) return ctx.redirect('/login?next=/checkout/' + ctx.params.id);
    const { t, locale, user } = ctx;
    const pay = ctx.db.prepare('SELECT * FROM payments WHERE id = ?').get(ctx.params.id);
    if (!pay || (pay.student_id !== user.id && user.role !== 'admin')) return ctx.redirect('/app/payments');
    if (pay.status === 'paid') return ctx.redirect('/checkout/' + pay.id + '/done');
    const course = data.getCourse(pay.course_id);
    const body = `
<div class="quiz-shell stack">
  <div><h2 style="font-size:22px">${e(t('checkout_title'))}</h2><p class="small muted" style="margin:4px 0 0">${e(t('checkout_sub'))}</p></div>
  <form method="post" action="/checkout/${pay.id}/pay" class="split">
    <div class="stack">
      <section class="card card-pad">
        <h3 style="font-size:16px;margin-bottom:12px">${e(t('method'))}</h3>
        <div class="radio-cards">
          <label class="radio-card"><input type="radio" name="method" value="card" checked>${icon('card')}<span>${e(t('pay_card'))}</span></label>
          <label class="radio-card"><input type="radio" name="method" value="fawry">${icon('tag')}<span>${e(t('pay_fawry'))}</span></label>
          <label class="radio-card"><input type="radio" name="method" value="wallet">${icon('money')}<span>${e(t('pay_wallet'))}</span></label>
        </div>
        <div data-method-panel="card" style="margin-top:18px">
          <div class="field"><label>${e(t('card_number'))}</label><input class="input mono" name="card_number" value="4242 4242 4242 4242" autocomplete="cc-number"></div>
          <div class="form-row">
            <div class="field"><label>${e(t('card_exp'))}</label><input class="input mono" name="card_exp" value="12/29"></div>
            <div class="field"><label>${e(t('card_cvv'))}</label><input class="input mono" name="card_cvv" value="123"></div>
          </div>
        </div>
        <div data-method-panel="fawry" hidden>
          <p class="small muted">${e(t('fawry_note'))}</p>
          <div class="row" style="gap:10px"><span class="mono" style="font-size:20px;letter-spacing:.14em;color:#3A2551">${e(pay.fawry_ref || pay.provider_ref)}</span>
          <button type="button" class="btn btn-soft btn-sm" data-copy="${e(pay.fawry_ref || pay.provider_ref)}">${e(locale === 'ar' ? 'نسخ الكود' : 'Copy code')}</button></div>
        </div>
        <div data-method-panel="wallet" hidden>
          <p class="small muted">${e(t('wallet_note'))}</p>
          <div class="field"><label>${e(t('wallet_phone'))}</label><input class="input mono" name="wallet_phone" value="${e(user.phone || '01000000000')}"></div>
        </div>
      </section>
      <p class="tiny muted row" style="gap:7px">${icon('shield')}${e(t('secure_note'))}</p>
    </div>
    <aside class="card card-pad buy-card">
      <h3 style="font-size:16px;margin-bottom:12px">${e(t('order_summary'))}</h3>
      <div class="row" style="gap:12px;margin-bottom:14px">
        ${course ? courseGlyph(course.category, { size: 44, soft: true }) : ''}
        <div><b class="small" style="display:block">${e(course ? (locale === 'ar' ? course.title_ar : course.title_en) : '')}</b>
        <span class="tiny muted">${e(course ? course.teacher_name : '')}</span></div>
      </div>
      <div class="row-between small" style="padding:8px 0;border-top:1px dashed var(--line)"><span class="muted">${e(t('price'))}</span><b>${money(pay.amount_cents, locale, pay.currency)}</b></div>
      <div class="row-between" style="padding:10px 0"><span class="small muted">${e(t('total'))}</span><b style="font-size:20px;color:#3A2551">${money(pay.amount_cents, locale, pay.currency)}</b></div>
      <button class="btn btn-accent btn-block" type="submit">${icon('card')}${e(t('pay_now'))}</button>
    </aside>
  </form>
</div>`;
    ctx.send(appLayout(ctx, { title: t('checkout_title'), active: '/app/payments', body }));
  });

  router.post('/checkout/:id/pay', (ctx) => {
    if (!ctx.user) return ctx.redirect('/login');
    const pay = ctx.db.prepare('SELECT * FROM payments WHERE id = ?').get(ctx.params.id);
    if (!pay || pay.student_id !== ctx.user.id) return ctx.redirect('/app/payments');
    const method = ['card', 'fawry', 'wallet'].includes(ctx.body.method) ? ctx.body.method : 'card';
    ctx.db.prepare('UPDATE payments SET method = ? WHERE id = ?').run(method, pay.id);
    payments.confirmPayment(ctx.db, pay.id);
    log(ctx.db, ctx.user.id, 'payment_paid', `${pay.amount_cents / 100} ${pay.currency} via ${method}`);
    ctx.redirect('/checkout/' + pay.id + '/done');
  });

  router.get('/checkout/:id/done', (ctx) => {
    if (!ctx.user) return ctx.redirect('/login');
    const { t, locale, user } = ctx;
    const pay = ctx.db.prepare('SELECT * FROM payments WHERE id = ?').get(ctx.params.id);
    if (!pay || pay.student_id !== user.id) return ctx.redirect('/app/payments');
    const body = `<div class="quiz-shell"><div class="card card-pad result-hero">
      <div class="kpi-ico" style="width:64px;height:64px;border-radius:20px;margin:0 auto 14px;background:rgba(87,196,163,.2);color:#0F5C4B">${icon('check')}</div>
      <h2 style="font-size:24px">${e(t('payment_success'))}</h2>
      <p class="muted small">${e(t('payment_success_sub'))}</p>
      <div class="row" style="justify-content:center;margin-top:6px">
        <span class="pill">${e(t('reference'))}: <b class="mono">${e(pay.provider_ref)}</b></span>
        <span class="pill">${money(pay.amount_cents, locale, pay.currency)}</span>
      </div>
      <div class="row" style="justify-content:center;margin-top:22px">
        <a class="btn btn-accent" href="/app/course/${pay.course_id}">${e(t('continue_learning'))}${icon('arrow')}</a>
        <a class="btn btn-ghost" href="/app/payments">${e(t('payments_title'))}</a>
      </div>
    </div></div>`;
    ctx.send(appLayout(ctx, { title: t('payment_success'), active: '/app/payments', body }));
  });

  router.get('/app/profile', (ctx) => {
    const { t, locale, user } = ctx;
    const body = `
${require('../lib/ui').pageHero(t('profile_title'), t('profile_sub'), '')}
<div class="split">
  <section class="card">
    <div class="card-head"><h3>${e(t('details'))}</h3></div>
    <div class="card-body">
      <form method="post" action="/app/profile">
        <div class="row" style="gap:14px;margin-bottom:18px">${avatar(user.name, { size: 62 })}
          <div><b>${e(user.name)}</b><div class="tiny muted">${e(user.email)}</div>
          <span class="badge badge-muted">${e(t(user.role === 'teacher' ? 'role_teacher' : user.role === 'admin' ? 'role_admin' : 'role_student'))}</span></div></div>
        <div class="form-row">
          <div class="field"><label>${e(t('name'))}</label><input class="input" name="name" value="${e(user.name)}" required></div>
          <div class="field"><label>${e(t('phone'))}</label><input class="input" name="phone" value="${e(user.phone || '')}"></div>
        </div>
        ${user.role === 'teacher' ? `<div class="field"><label>${e(t('headline'))} (AR)</label><input class="input" name="headline_ar" value="${e(user.headline_ar || '')}"></div>
        <div class="field"><label>${e(t('headline'))} (EN)</label><input class="input" name="headline_en" value="${e(user.headline_en || '')}"></div>` : ''}
        <div class="field"><label>${e(t('bio'))}</label><textarea class="textarea" name="bio">${e(user.bio || '')}</textarea></div>
        <div class="field"><label>${e(t('language'))}</label>
          <select class="select" name="locale">
            <option value="ar" ${user.locale === 'ar' ? 'selected' : ''}>${e(t('arabic'))}</option>
            <option value="en" ${user.locale === 'en' ? 'selected' : ''}>${e(t('english'))}</option>
          </select></div>
        <button class="btn btn-primary" type="submit">${icon('check')}${e(t('save'))}</button>
      </form>
    </div>
  </section>
  <aside class="card card-pad">
    <h3 style="font-size:16px;margin-bottom:10px">${e(t('role'))}</h3>
    <p class="small muted">${e(locale === 'ar' ? 'الصلاحيات بتتحدد من نوع الحساب، وتغييرها من الإدارة بس.' : 'Permissions come from the account type; only admin can change it.')}</p>
    <div class="row" style="gap:8px;margin-top:10px">
      ${['student', 'teacher', 'admin'].map((r) => `<span class="pill ${user.role === r ? 'is-active' : ''}">${e(t('role_' + r))}</span>`).join('')}
    </div>
  </aside>
</div>`;
    ctx.send(appLayout(ctx, { title: t('profile_title'), active: '/app/profile', body }));
  });

  router.post('/app/profile', (ctx) => {
    const { user, db } = ctx;
    const name = (ctx.body.name || '').trim() || user.name;
    const phone = (ctx.body.phone || '').trim();
    const bio = (ctx.body.bio || '').trim();
    const locale = ctx.body.locale === 'en' ? 'en' : 'ar';
    db.prepare('UPDATE users SET name = ?, phone = ?, bio = ?, locale = ? WHERE id = ?').run(name, phone, bio, locale, user.id);
    if (user.role === 'teacher') {
      db.prepare('UPDATE users SET headline_ar = ?, headline_en = ? WHERE id = ?')
        .run((ctx.body.headline_ar || '').trim(), (ctx.body.headline_en || '').trim(), user.id);
    }
    log(db, user.id, 'profile_update', name);
    ctx.setCookie('locale', locale, 365 * 24 * 3600);
    ctx.setFlash(ctx.t('saved_ok'), 'ok');
    ctx.redirect('/app/profile');
  });

  router.get('/files/:id', (ctx) => {
    if (!ctx.user) return ctx.redirect('/login');
    const m = ctx.db.prepare('SELECT * FROM materials WHERE id = ?').get(ctx.params.id);
    if (!m) { ctx.res.writeHead(404); return ctx.res.end('not found'); }
    const { access } = courseAccess(ctx, m.course_id);
    if (!access) { ctx.res.writeHead(403); return ctx.res.end('forbidden'); }
    const file = path.join(__dirname, '..', 'data', 'uploads', m.stored_name);
    if (!fs.existsSync(file)) { ctx.res.writeHead(404); return ctx.res.end('missing'); }
    ctx.res.writeHead(200, {
      'Content-Type': m.mime || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(m.filename)}"`,
      'Content-Length': fs.statSync(file).size
    });
    fs.createReadStream(file).pipe(ctx.res);
  });
}

function monthLabel(ym, locale) {
  const [y, m] = String(ym).split('-').map(Number);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' })
    .format(new Date(Date.UTC(y, (m || 1) - 1, 1)));
}

function activityText(action, locale) {
  const map = {
    login: ['تسجيل دخول', 'Signed in'],
    register: ['حساب جديد', 'New account'],
    enroll_free: ['اشتراك في كورس مجاني', 'Enrolled in a free course'],
    payment_paid: ['دفع ناجح', 'Payment completed'],
    lesson_complete: ['إكمال درس', 'Lesson completed'],
    quiz_start: ['بدء امتحان', 'Quiz started'],
    quiz_submit: ['تسليم امتحان', 'Quiz submitted'],
    profile_update: ['تحديث الملف', 'Profile updated'],
    course_create: ['إنشاء كورس', 'Course created'],
    course_update: ['تحديث كورس', 'Course updated'],
    course_publish: ['نشر كورس', 'Course published'],
    course_unpublish: ['إلغاء نشر كورس', 'Course unpublished'],
    lesson_create: ['إضافة درس', 'Lesson added'],
    lesson_delete: ['حذف درس', 'Lesson deleted'],
    material_upload: ['رفع ملف', 'File uploaded'],
    quiz_create: ['إنشاء امتحان', 'Quiz created'],
    question_create: ['إضافة سؤال', 'Question added'],
    question_delete: ['حذف سؤال', 'Question deleted'],
    role_change: ['تغيير صلاحية', 'Role changed'],
    user_status: ['تغيير حالة مستخدم', 'User status changed'],
    course_status: ['تغيير حالة كورس', 'Course status changed']
  };
  const row = map[action] || [action, action];
  return locale === 'ar' ? row[0] : row[1];
}

module.exports = { register, activityText, monthLabel };
