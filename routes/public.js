'use strict';
const { e, money, num, icon, courseCard, siteLayout, avatar, badge, ring, kpi, courseGlyph } = require('../lib/ui');
const data = require('../lib/data');
const { hashPassword, verifyPassword, createSession, log } = require('../lib/auth');
const { now } = require('../lib/db');

const CATEGORIES = ['physics', 'math', 'english', 'chemistry', 'programming', 'arabic'];

function register(router) {
  router.get('/', (ctx) => {
    const { t, locale } = ctx;
    const stats = data.platformStats();
    const popular = data.listCourses({ status: 'published', orderBy: 'students', limit: 3 });
    const teachers = ctx.db.prepare("SELECT * FROM users WHERE role = 'teacher' AND status = 'active' ORDER BY id LIMIT 3").all();
    const art = data.topCourses(3);

    const artHtml = `<div class="hero-art">
      <div class="hero-card">
        <div class="hero-card-top"><b>${e(locale === 'ar' ? 'آخر ما اتضاف' : 'Latest on Dars')}</b>${badge('published', t)}</div>
        ${art.map((c) => {
          const a = c.accent || 'plum';
          return `<div class="hero-course">
            ${courseGlyph(c.category, { size: 40, soft: true })}
            <span class="hc-t"><b>${e(locale === 'ar' ? c.title_ar : c.title_en)}</b><span>${e(c.teacher_name)} · ${num(c.lesson_count)} ${e(t('lessons_count'))}</span></span>
            <span class="price">${money(c.price_cents, locale, c.currency)}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="hero-float one">${ring(72, { size: 44, stroke: 6, tone: '#57C4A3' })}<span><b>${e(locale === 'ar' ? 'تقدّم الطالب' : 'Student progress')}</b><span>${e(locale === 'ar' ? 'بيتحدّث مع كل درس' : 'Updates with every lesson')}</span></span></div>
      <div class="hero-float two">${icon('check')}<span><b>${e(locale === 'ar' ? 'تصحيح فوري' : 'Instant grading')}</b><span>${e(locale === 'ar' ? 'امتحانات بتصحح لوحدها' : 'Quizzes grade themselves')}</span></span></div>
    </div>`;

    const body = `
<section class="hero">
  <div>
    <span class="hero-kicker">${icon('spark')}${e(t('hero_kicker'))}</span>
    <h1>${e(t('hero_title'))}</h1>
    <p class="lead">${e(t('hero_sub'))}</p>
    <div class="hero-cta">
      <a class="btn btn-primary" href="/courses">${e(t('hero_cta'))}${icon('arrow')}</a>
      <a class="btn btn-ghost" href="/register?role=teacher">${e(t('hero_cta2'))}</a>
    </div>
    <div class="hero-stats">
      <div><b>${num(stats.students)}</b><span>${e(t('stat_students'))}</span></div>
      <div><b>${num(stats.courses)}</b><span>${e(t('stat_courses'))}</span></div>
      <div><b>${num(stats.lessons)}</b><span>${e(t('stat_lessons'))}</span></div>
      <div><b>${num(stats.teachers)}</b><span>${e(t('stat_teachers'))}</span></div>
    </div>
  </div>
  ${artHtml}
</section>

<section class="section-head">
  <div><h2>${e(t('popular'))}</h2><p>${e(locale === 'ar' ? 'كورسات الطلبة بيدخلوها أكتر' : 'The courses students join most')}</p></div>
  <a class="btn btn-ghost btn-sm" href="/courses">${e(t('view_all'))}${icon('arrow')}</a>
</section>
<div class="grid grid-3" style="margin-bottom:46px">
  ${popular.map((c) => courseCard(c, ctx, { cta: t('go_to_course') })).join('')}
</div>

<section class="section-head">
  <div><h2>${e(locale === 'ar' ? 'المدرسين على دَرْس' : 'Teachers on Dars')}</h2><p>${e(locale === 'ar' ? 'مدرسين بنوا كورساتهم درس درس' : 'Teachers who built their courses lesson by lesson')}</p></div>
</section>
<div class="teacher-strip" style="margin-bottom:46px">
  ${teachers.map((tt) => `<div class="teacher-card">${avatar(tt.name, { size: 44, accent: 'saffron' })}
    <div><b>${e(tt.name)}</b><span>${e(locale === 'ar' ? tt.headline_ar : (tt.headline_en || tt.headline_ar))}</span></div></div>`).join('')}
</div>

<section class="band">
  <div><b>${num(stats.enrolls)}</b><span>${e(locale === 'ar' ? 'اشتراك نشط' : 'Active enrollments')}</span></div>
  <div><b>${num(stats.lessons)}</b><span>${e(locale === 'ar' ? 'درس مسجّل' : 'Recorded lessons')}</span></div>
  <div><b>${num(stats.courses)}</b><span>${e(locale === 'ar' ? 'كورس منشور' : 'Published courses')}</span></div>
  <div><b>${num(stats.teachers)}</b><span>${e(locale === 'ar' ? 'مدرس معتمد' : 'Verified teachers')}</span></div>
</section>

<section id="about" style="margin-bottom:40px">
  <div class="section-head"><div><h2>${e(locale === 'ar' ? 'إزاي دَرْس بيشتغل' : 'How Dars works')}</h2>
  <p>${e(locale === 'ar' ? 'ثلاث خطوات من التسجيل لحد ما تشوف درجتك.' : 'Three steps from sign-up to your first grade.')}</p></div></div>
  <div class="grid grid-3">
    <div class="card card-pad"><div class="kpi-ico" style="margin-bottom:12px">${icon('user')}</div>
      <h3 style="font-size:16px;margin-bottom:6px">${e(locale === 'ar' ? '١. اعمل حساب' : '1. Create an account')}</h3>
      <p class="muted small" style="margin:0">${e(locale === 'ar' ? 'طالب أو مدرس، بصلاحيات مختلفة تمامًا وكل واحد يشوف اللي يخصه بس.' : 'Student or teacher, each with its own portal and permissions.')}</p></div>
    <div class="card card-pad"><div class="kpi-ico" style="margin-bottom:12px">${icon('book')}</div>
      <h3 style="font-size:16px;margin-bottom:6px">${e(locale === 'ar' ? '٢. اشترك في كورس' : '2. Enroll in a course')}</h3>
      <p class="muted small" style="margin:0">${e(locale === 'ar' ? 'الدفع بالبطاقة أو فوري أو المحفظة، والكورس يتفتح على حسابك على طول.' : 'Pay by card, Fawry or wallet and the course unlocks right away.')}</p></div>
    <div class="card card-pad"><div class="kpi-ico" style="margin-bottom:12px">${icon('chart')}</div>
      <h3 style="font-size:16px;margin-bottom:6px">${e(locale === 'ar' ? '٣. اتعلم وقيس تقدّمك' : '3. Learn and measure it')}</h3>
      <p class="muted small" style="margin:0">${e(locale === 'ar' ? 'علّم الدروس، حمّل الملفات، وحل الامتحانات وشوف درجتك فورًا.' : 'Complete lessons, download files, and see your quiz score instantly.')}</p></div>
  </div>
</section>`;

    ctx.send(siteLayout(ctx, { title: locale === 'ar' ? 'منصة تعليمية أونلاين' : 'Online learning platform', active: '/', body }));
  });

  router.get('/courses', (ctx) => {
    const { t, locale } = ctx;
    const q = (ctx.query.get('q') || '').trim();
    const category = ctx.query.get('category') || 'all';
    const courses = data.listCourses({ status: 'published', q, category });
    const body = `
${require('../lib/ui').pageHero(t('nav_courses'), locale === 'ar' ? 'اختار المادة اللي محتاجها' : 'Pick the subject you need',
      locale === 'ar' ? 'كل كورس فيه دروس مسجّلة وملفات وامتحانات بتصحيح فوري.' : 'Every course has recorded lessons, files and instant-graded quizzes.')}
<form class="row" method="get" action="/courses" style="margin-bottom:18px">
  <input class="input" style="max-width:340px" type="search" name="q" value="${e(q)}" placeholder="${e(t('search_placeholder'))}">
  <button class="btn btn-primary btn-sm" type="submit">${icon('search')}${e(locale === 'ar' ? 'بحث' : 'Search')}</button>
  <span class="spacer"></span>
</form>
<div class="row" style="margin-bottom:20px">
  <a class="pill ${category === 'all' ? 'is-active' : ''}" href="/courses${q ? '?q=' + encodeURIComponent(q) : ''}">${e(locale === 'ar' ? 'كل المواد' : 'All')}</a>
  ${CATEGORIES.map((c) => `<a class="pill ${category === c ? 'is-active' : ''}" href="/courses?category=${c}${q ? '&q=' + encodeURIComponent(q) : ''}">${e(ctx.catLabel(c))}</a>`).join('')}
</div>
${courses.length ? `<div class="grid grid-3">${courses.map((c) => courseCard(c, ctx, { cta: t('go_to_course') })).join('')}</div>` : require('../lib/ui').emptyState(t('no_data'), 'book')}`;
    ctx.send(siteLayout(ctx, { title: t('nav_courses'), active: '/courses', body }));
  });

  router.get('/courses/:slug', (ctx) => {
    const { t, locale, user } = ctx;
    const course = data.getCourseBySlug(ctx.params.slug);
    if (!course || (course.status !== 'published' && (!user || (user.role !== 'admin' && user.id !== course.teacher_id)))) {
      return ctx.send(siteLayout(ctx, { title: '404', body: `<div class="empty">${icon('help')}<p>404</p></div>` }), 404);
    }
    const lessons = data.lessonsOf(course.id);
    const quizzes = data.quizzesOf(course.id);
    const teacher = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(course.teacher_id);
    const enroll = user && user.role === 'student' ? data.enrollmentOf(user.id, course.id) : null;
    const title = locale === 'ar' ? course.title_ar : (course.title_en || course.title_ar);
    const summary = locale === 'ar' ? course.summary_ar : (course.summary_en || course.summary_ar);
    const desc = locale === 'ar' ? course.description_ar : (course.description_en || course.description_ar);
    const a = require('../lib/ui').accent(course.accent);
    const isOwner = user && user.id === course.teacher_id;

    const cta = !user
      ? `<a class="btn btn-accent btn-block" href="/login?next=/courses/${e(course.slug)}">${e(t('enroll_now'))}</a>`
      : enroll && enroll.status !== 'pending'
        ? `<a class="btn btn-accent btn-block" href="/app/course/${course.id}">${e(t('continue_learning'))}</a>`
        : isOwner
          ? `<a class="btn btn-primary btn-block" href="/teach/course/${course.id}">${e(t('course_editor'))}</a>`
          : `<form method="post" action="/courses/${e(course.slug)}/enroll"><button class="btn btn-accent btn-block" type="submit">${e(t('enroll_now'))}</button></form>`;

    const body = `
<div class="detail-hero" style="--a1:${a[0]};--a2:${a[1]}">
  <span class="chip">${e(ctx.catLabel(course.category))}</span>
  <h1>${e(title)}</h1>
  <p>${e(summary)}</p>
  <div class="detail-meta">
    <span>${icon('user')}${e(course.teacher_name)}</span>
    <span>${icon('play')}${num(lessons.length)} ${e(t('lessons_count'))}</span>
    <span>${icon('clock')}${num(Math.round(course.total_min / 60) || course.hours)} ${e(t('hours_count'))}</span>
    <span>${icon('users')}${num(course.student_count)} ${e(t('students_enrolled'))}</span>
    <span>${icon('help')}${num(quizzes.length)} ${e(t('quiz_one'))}</span>
  </div>
</div>
<div class="split">
  <div class="stack">
    <section class="card">
      <div class="card-head"><h3>${e(t('about_course'))}</h3></div>
      <div class="card-body"><div class="prose" style="white-space:pre-wrap">${e(desc)}</div></div>
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('curriculum'))}</h3><span class="sub">${num(lessons.length)} ${e(t('lessons_count'))}</span></div>
      <div>
        ${lessons.length ? lessons.map((l, i) => `<div class="curriculum-item ${l.is_preview || enroll ? '' : 'is-locked'}">
          <span class="ci-idx">${num(i + 1)}</span>
          <span class="ci-t"><b>${e(locale === 'ar' ? l.title_ar : (l.title_en || l.title_ar))}</b>
            <span>${l.duration_min ? num(l.duration_min) + ' ' + e(t('minutes')) : ''} ${l.is_preview ? '· ' + e(t('preview')) : ''}</span></span>
          ${l.is_preview || enroll ? icon('play') : icon('lock')}
        </div>`).join('') : `<div class="empty"><p>${e(t('no_lessons'))}</p></div>`}
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>${e(t('instructor'))}</h3></div>
      <div class="card-body row" style="align-items:flex-start">
        ${avatar(teacher.name, { size: 58, accent: 'saffron' })}
        <div style="flex:1">
          <b style="font-size:16px">${e(teacher.name)}</b>
          <p class="muted small" style="margin:2px 0 8px">${e(locale === 'ar' ? teacher.headline_ar : (teacher.headline_en || teacher.headline_ar))}</p>
          <p class="prose small" style="margin:0">${e(teacher.bio || '')}</p>
        </div>
      </div>
    </section>
  </div>
  <aside class="card card-pad buy-card">
    <div class="buy-price">${money(course.price_cents, locale, course.currency)}</div>
    <p class="muted small" style="margin:4px 0 16px">${e(locale === 'ar' ? 'وصول كامل للكورس مدى الحياة' : 'Lifetime access to the course')}</p>
    ${cta}
    <div style="margin-top:18px;display:flex;flex-direction:column;gap:9px" class="small">
      ${[t('what_you_get_1'), t('what_you_get_2'), t('what_you_get_3'), t('what_you_get_4')].map((x) => `<span class="row" style="gap:8px;color:#3A2551">${icon('check')}${e(x)}</span>`).join('')}
    </div>
  </aside>
</div>`;
    ctx.send(siteLayout(ctx, { title, body }));
  });

  // ---------- auth ----------
  router.get('/login', (ctx) => {
    const { t, locale } = ctx;
    const next = ctx.query.get('next') || '';
    const body = `<div class="auth-wrap">
      <div class="auth-aside">
        <span class="hero-kicker">${icon('spark')}${e(t('brand'))}</span>
        <h1>${e(locale === 'ar' ? 'ارجع لمكانك بالظبط' : 'Pick up exactly where you stopped')}</h1>
        <p>${e(t('login_sub'))}</p>
        <div class="auth-points">
          <div class="auth-point">${icon('check')}<div><b>${e(locale === 'ar' ? 'تقدّمك محفوظ' : 'Progress saved')}</b><span>${e(locale === 'ar' ? 'كل درس علّمته وكل امتحان حلّلته.' : 'Every lesson completed and quiz taken.')}</span></div></div>
          <div class="auth-point">${icon('check')}<div><b>${e(locale === 'ar' ? 'صلاحيات منفصلة' : 'Separate roles')}</b><span>${e(locale === 'ar' ? 'الطالب والمدرس والإدارة كل واحد ليه بوابته.' : 'Student, teacher and admin each have their own portal.')}</span></div></div>
        </div>
      </div>
      <div class="auth-card">
        <h2>${e(t('login_title'))}</h2>
        <p>${e(t('login_sub'))}</p>
        <form method="post" action="/login" id="auth-form">
          <input type="hidden" name="next" value="${e(next)}">
          <div class="field"><label>${e(t('email'))}</label><input class="input" type="email" name="email" required autocomplete="email" placeholder="you@example.com"></div>
          <div class="field"><label>${e(t('password'))}</label><input class="input" type="password" name="password" required autocomplete="current-password" placeholder="••••••••"></div>
          <button class="btn btn-primary btn-block" type="submit">${e(t('login_title'))}</button>
        </form>
        <p class="small muted" style="margin:16px 0 0">${e(t('no_account'))} <a href="/register" style="color:#7B4FA8;font-weight:600">${e(t('nav_register'))}</a></p>
        <div class="demo-box">
          <b>${e(t('demo_accounts'))}</b>
          ${[['student', 'يوسف عادل', 'youssef@student.dars.app', 'student123'], ['teacher', 'أ. محمود الشريف', 'mahmoud@dars.app', 'teacher123'], ['admin', 'إدارة دَرْس', 'admin@dars.app', 'admin123']]
            .map(([r, n, em, pw]) => `<div class="demo-row"><span>${e(n)}</span><span class="mono">${e(em)}</span>
              <button type="button" class="btn btn-soft btn-sm" data-demo-email="${e(em)}" data-demo-password="${e(pw)}">${e(t('fill_demo'))}</button></div>`).join('')}
        </div>
      </div>
    </div>`;
    ctx.send(siteLayout(ctx, { title: t('login_title'), active: '/login', body }));
  });

  router.post('/login', (ctx) => {
    const email = (ctx.body.email || '').trim().toLowerCase();
    const password = ctx.body.password || '';
    const user = ctx.db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return ctx.redirect('/login?error=1' + (ctx.body.next ? '&next=' + encodeURIComponent(ctx.body.next) : ''));
    }
    if (user.status !== 'active') return ctx.redirect('/login?error=2');
    const token = createSession(ctx.db, user.id);
    ctx.setCookie('sid', token, 30 * 24 * 3600);
    log(ctx.db, user.id, 'login', user.email);
    const home = user.role === 'teacher' ? '/teach' : user.role === 'admin' ? '/admin' : '/app';
    ctx.redirect(ctx.body.next && ctx.body.next.startsWith('/') ? ctx.body.next : home);
  });

  router.get('/register', (ctx) => {
    const { t, locale } = ctx;
    const role = ctx.query.get('role') === 'teacher' ? 'teacher' : 'student';
    const body = `<div class="auth-wrap">
      <div class="auth-aside">
        <span class="hero-kicker">${icon('spark')}${e(t('brand'))}</span>
        <h1>${e(locale === 'ar' ? 'ابدأ من هنا' : 'Start here')}</h1>
        <p>${e(t('register_sub'))}</p>
        <div class="auth-points">
          <div class="auth-point">${icon('check')}<div><b>${e(locale === 'ar' ? 'للطالب' : 'For students')}</b><span>${e(locale === 'ar' ? 'اشترك في الكورسات، حل الامتحانات، وشوف درجاتك وتقدّمك.' : 'Enroll, take quizzes, track grades and progress.')}</span></div></div>
          <div class="auth-point">${icon('check')}<div><b>${e(locale === 'ar' ? 'للمدرس' : 'For teachers')}</b><span>${e(locale === 'ar' ? 'انشر كورساتك، ارفع ملفاتك، واعمل امتحانات واعرف أرباحك.' : 'Publish courses, upload files, build quizzes, track earnings.')}</span></div></div>
        </div>
      </div>
      <div class="auth-card">
        <h2>${e(t('register_title'))}</h2>
        <p>${e(t('register_sub'))}</p>
        <form method="post" action="/register" id="auth-form">
          <div class="field"><label>${e(t('role'))}</label>
            <div class="radio-cards">
              <label class="radio-card"><input type="radio" name="role" value="student" ${role === 'student' ? 'checked' : ''}>${icon('user')}<span>${e(t('role_student'))}</span></label>
              <label class="radio-card"><input type="radio" name="role" value="teacher" ${role === 'teacher' ? 'checked' : ''}>${icon('book')}<span>${e(t('role_teacher'))}</span></label>
            </div>
          </div>
          <div class="field"><label>${e(t('name'))}</label><input class="input" name="name" required placeholder="${e(locale === 'ar' ? 'اسمك الكامل' : 'Your full name')}"></div>
          <div class="field"><label>${e(t('email'))}</label><input class="input" type="email" name="email" required placeholder="you@example.com"></div>
          <div class="form-row">
            <div class="field"><label>${e(t('password'))}</label><input class="input" type="password" name="password" required minlength="6" placeholder="6+"></div>
            <div class="field"><label>${e(t('phone'))}</label><input class="input" name="phone" placeholder="010…"></div>
          </div>
          <button class="btn btn-primary btn-block" type="submit">${e(t('nav_register'))}</button>
        </form>
        <p class="small muted" style="margin:16px 0 0">${e(t('have_account'))} <a href="/login" style="color:#7B4FA8;font-weight:600">${e(t('nav_login'))}</a></p>
      </div>
    </div>`;
    ctx.send(siteLayout(ctx, { title: t('register_title'), active: '/register', body }));
  });

  router.post('/register', (ctx) => {
    const b = ctx.body;
    const role = b.role === 'teacher' ? 'teacher' : 'student';
    const name = (b.name || '').trim();
    const email = (b.email || '').trim().toLowerCase();
    const password = b.password || '';
    if (!name || !email || password.length < 6) return ctx.redirect('/register?error=1&role=' + role);
    const exists = ctx.db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return ctx.redirect('/register?error=2');
    const info = ctx.db.prepare('INSERT INTO users (name, email, password_hash, role, locale, phone, created_at) VALUES (?,?,?,?,?,?,?)')
      .run(name, email, hashPassword(password), role, ctx.locale, (b.phone || '').trim(), now());
    const id = Number(info.lastInsertRowid);
    if (role === 'teacher') {
      ctx.db.prepare('UPDATE users SET headline_ar = ?, headline_en = ? WHERE id = ?')
        .run('مدرس على دَرْس', 'Teacher on Dars', id);
    }
    const token = createSession(ctx.db, id);
    ctx.setCookie('sid', token, 30 * 24 * 3600);
    log(ctx.db, id, 'register', `${role}: ${email}`);
    ctx.redirect(role === 'teacher' ? '/teach' : '/app');
  });

  router.post('/logout', (ctx) => {
    const { destroySession } = require('../lib/auth');
    destroySession(ctx.db, ctx.cookies.sid);
    ctx.setCookie('sid', '', 0);
    ctx.redirect('/');
  });

  router.get('/locale/:code', (ctx) => {
    const code = ctx.params.code === 'en' ? 'en' : 'ar';
    ctx.setCookie('locale', code, 365 * 24 * 3600);
    if (ctx.user) ctx.db.prepare('UPDATE users SET locale = ? WHERE id = ?').run(code, ctx.user.id);
    const next = ctx.query.get('next') || '/';
    ctx.redirect(next.startsWith('/') ? next : '/');
  });

  // enroll (student)
  router.post('/courses/:slug/enroll', (ctx) => {
    const course = data.getCourseBySlug(ctx.params.slug);
    if (!course) return ctx.redirect('/courses');
    if (!ctx.user) return ctx.redirect('/login?next=/courses/' + course.slug);
    if (ctx.user.role !== 'student') return ctx.redirect('/courses/' + course.slug);
    const existing = data.enrollmentOf(ctx.user.id, course.id);
    if (existing && existing.status !== 'pending') return ctx.redirect('/app/course/' + course.id);
    let enrollmentId = existing ? existing.id : null;
    if (!existing) {
      const info = ctx.db.prepare('INSERT INTO enrollments (course_id, student_id, status, created_at) VALUES (?,?,?,?)')
        .run(course.id, ctx.user.id, course.price_cents === 0 ? 'active' : 'pending', now());
      enrollmentId = Number(info.lastInsertRowid);
    }
    if (course.price_cents === 0) {
      ctx.db.prepare('INSERT INTO payments (enrollment_id, student_id, course_id, amount_cents, currency, method, provider, provider_ref, status, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(enrollmentId, ctx.user.id, course.id, 0, course.currency, 'free', 'sandbox', 'FREE', 'paid', now(), now());
      log(ctx.db, ctx.user.id, 'enroll_free', course.title_ar);
      return ctx.redirect('/app/course/' + course.id);
    }
    const payments = require('../lib/payments');
    const pay = payments.createCheckout(ctx.db, {
      studentId: ctx.user.id, courseId: course.id, enrollmentId,
      amountCents: course.price_cents, currency: course.currency, method: 'card'
    });
    ctx.redirect('/checkout/' + pay.id);
  });
}

module.exports = { register, CATEGORIES };
