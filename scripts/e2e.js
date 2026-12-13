'use strict';
// End-to-end click-through test + screenshots.
// Boots a throwaway copy of the database, drives a real Chrome browser through every flow,
// asserts the important outcomes, and writes screenshots to /downloads/dars-shots.
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4399);
const BASE = `http://localhost:${PORT}`;
const DB_FILE = path.join(ROOT, 'data', 'e2e.db');
const SHOTS = process.env.SHOT_DIR || '/downloads/dars-shots';

for (const f of [DB_FILE, DB_FILE + '-wal', DB_FILE + '-shm']) { try { fs.unlinkSync(f); } catch (e) {} }
fs.mkdirSync(SHOTS, { recursive: true });

const seed = spawnSync(process.execPath, ['--no-warnings', path.join('scripts', 'seed.js')], {
  cwd: ROOT, env: { ...process.env, DB_PATH: DB_FILE }, encoding: 'utf8'
});
if (seed.status !== 0) { console.error(seed.stdout, seed.stderr); process.exit(1); }

const server = spawn(process.execPath, ['--no-warnings', 'server.js'], {
  cwd: ROOT, env: { ...process.env, PORT: String(PORT), DB_PATH: DB_FILE }, stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

const db = new DatabaseSync(DB_FILE);
const problems = [];
const steps = [];

function log(msg) { console.log('  ' + msg); }
async function shot(page, name, opts) {
  const file = path.join(SHOTS, name + '.png');
  await page.screenshot({ path: file, fullPage: !!(opts && opts.full), type: 'png' });
  steps.push(name);
  return file;
}
async function go(page, url) {
  const res = await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  if (!res || res.status() >= 400) problems.push(`HTTP ${res && res.status()} on ${url}`);
  return res;
}
async function clickAndWait(page, selector) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 }),
    page.click(selector)
  ]);
}
function must(cond, msg) { if (!cond) { problems.push(msg); console.log('  ✗ ' + msg); } else { console.log('  ✓ ' + msg); } }

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  page.setDefaultTimeout(20000);
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('console: ' + m.text()); });

  // ---------- 1. landing ----------
  log('1. landing page (AR)');
  await go(page, '/');
  await page.evaluate(() => document.fonts.ready);
  const heroText = await page.$eval('.hero h1', (el) => el.textContent.trim());
  must(heroText.length > 5, 'hero headline renders: ' + heroText);
  must(await page.$eval('html', (el) => el.getAttribute('dir')) === 'rtl', 'document is RTL');
  await shot(page, '01-landing-ar');

  // ---------- 2. catalog ----------
  log('2. course catalog');
  await clickAndWait(page, '.hero-cta a.btn-primary');
  must(page.url().endsWith('/courses'), 'navigated to catalog');
  const cards = await page.$$eval('.course-card', (els) => els.length);
  must(cards >= 5, 'catalog lists ' + cards + ' courses');
  await shot(page, '02-catalog');

  // filter by category
  await clickAndWait(page, 'a.pill[href="/courses?category=physics"]');
  const physCards = await page.$$eval('.course-card', (els) => els.length);
  must(physCards >= 1, 'physics filter shows ' + physCards + ' courses');

  // ---------- 3. course detail ----------
  log('3. course detail');
  await clickAndWait(page, '.course-card');
  must(page.url().includes('/courses/'), 'opened course detail');
  must((await page.$$eval('.curriculum-item', (e) => e.length)) > 0, 'curriculum renders');
  await shot(page, '03-course-detail');

  // ---------- 4. register a new student ----------
  log('4. register a new student');
  await go(page, '/register');
  const email = 'test' + Date.now().toString().slice(-6) + '@student.dars.app';
  await page.type('input[name=name]', 'سلمى محمود');
  await page.type('input[name=email]', email);
  await page.type('input[name=password]', 'test1234');
  await page.type('input[name=phone]', '01099887766');
  await shot(page, '04-register');
  await clickAndWait(page, '#auth-form button[type=submit]');
  must(page.url().includes('/app'), 'registered and landed on student dashboard, got ' + page.url());

  // ---------- 5. enroll + checkout (fawry) ----------
  log('5. enroll in a paid course and pay');
  await go(page, '/courses/python-basics');
  await clickAndWait(page, 'form[action$="/enroll"] button');
  must(page.url().includes('/checkout/'), 'reached checkout, got ' + page.url());
  await page.click('input[name=method][value=fawry]');
  await page.waitForFunction(() => !document.querySelector('[data-method-panel="fawry"]').hidden);
  const ref = await page.$eval('[data-method-panel="fawry"] .mono', (el) => el.textContent.trim());
  must(/^\d{8}$/.test(ref), 'fawry reference generated: ' + ref);
  await shot(page, '05-checkout-fawry');
  await clickAndWait(page, '.buy-card button[type=submit]');
  must(page.url().endsWith('/done'), 'payment completed');
  const enrolled = db.prepare("SELECT status FROM enrollments WHERE student_id = (SELECT id FROM users WHERE email = ?)").get(email);
  must(enrolled && enrolled.status === 'active', 'enrollment activated in the database');
  const paid = db.prepare("SELECT status, amount_cents FROM payments WHERE student_id = (SELECT id FROM users WHERE email = ?)").get(email);
  must(paid && paid.status === 'paid' && paid.amount_cents === 35000, 'payment recorded as paid 350 EGP');
  await shot(page, '06-payment-success');

  // ---------- 6. learn + complete lesson ----------
  log('6. open the course and complete a lesson');
  await clickAndWait(page, '.row a.btn-accent');
  must(page.url().includes('/app/course/'), 'opened the learning view');
  must((await page.$$eval('.ln-item', (e) => e.length)) > 0, 'lesson list renders');
  await shot(page, '07-learn-view');
  await clickAndWait(page, '.lesson-foot form button');
  const doneCount = db.prepare(`SELECT COUNT(*) AS n FROM progress p JOIN users u ON u.id = p.student_id WHERE u.email = ?`).get(email).n;
  must(doneCount === 1, 'lesson marked complete in the database');

  // ---------- 7. take a quiz ----------
  log('7. take a quiz and get a score');
  const quizHref = await page.$eval('.lesson-nav a[href^="/app/quiz/"]', (el) => el.getAttribute('href'));
  await go(page, quizHref);
  await shot(page, '08-quiz-intro');
  await clickAndWait(page, 'form[action$="/start"] button');
  must(page.url().includes('/app/attempt/'), 'attempt started');
  const quizId = Number(quizHref.split('/').pop());
  const questions = db.prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY position').all(quizId);
  for (const q of questions) {
    await page.evaluate((qid, correct) => {
      const labels = Array.from(document.querySelectorAll('label.opt'));
      const target = labels.find((l) => l.textContent.trim() === correct);
      if (target) { target.querySelector('input').click(); return; }
      const input = document.querySelector(`input[name="q_${qid}"]`);
      if (input) { input.value = correct; input.dispatchEvent(new Event('input', { bubbles: true })); }
    }, q.id, q.correct);
  }
  await shot(page, '09-quiz-taking');
  await clickAndWait(page, 'form[action$="/submit"] button');
  const resultText = await page.$eval('.result-score', (el) => el.textContent.trim());
  const [got, max] = resultText.split('/').map((s) => Number(s.trim()));
  must(got === max && max > 0, `quiz graded: ${got}/${max} (all answers correct)`);
  must((await page.$$eval('.opt.is-correct', (e) => e.length)) > 0, 'answer review shows the correct options');
  await shot(page, '10-quiz-result', { full: true });

  // ---------- 8. dashboard + grades ----------
  log('8. student dashboard and grades');
  await go(page, '/app');
  must((await page.$$eval('.course-card', (e) => e.length)) > 0, 'dashboard lists enrolled courses');
  await shot(page, '11-student-dashboard');
  await go(page, '/app/grades');
  must((await page.$$eval('tbody tr', (e) => e.length)) >= 1, 'grades table has the new attempt');
  await shot(page, '12-grades');

  // ---------- 9. teacher flow ----------
  log('9. teacher: create course, lesson, quiz, publish');
  await page.evaluate(() => { const f = document.createElement('form'); f.method = 'POST'; f.action = '/logout'; document.body.appendChild(f); f.submit(); });
  await page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await go(page, '/login');
  await page.type('input[name=email]', 'mahmoud@dars.app');
  await page.type('input[name=password]', 'teacher123');
  await clickAndWait(page, '#auth-form button[type=submit]');
  must(page.url().includes('/teach'), 'teacher dashboard loaded');
  await shot(page, '13-teacher-dashboard');

  await go(page, '/teach/course/new');
  const titleAr = 'كورس تجربة ' + new Date().toLocaleTimeString('ar-EG');
  await page.type('input[name=title_ar]', titleAr);
  await page.type('input[name=title_en]', 'Browser test course');
  await page.type('input[name=summary_ar]', 'كورس اتعمل من المتصفح أثناء الاختبار.');
  await page.type('textarea[name=description_ar]', 'وصف تفصيلي للكورس التجريبي.');
  await clickAndWait(page, 'form.card button[type=submit]');
  const courseId = Number(page.url().split('/').pop());
  must(page.url().includes('/teach/course/' + courseId), 'course created (id ' + courseId + ')');

  await page.type('input[name=title_ar]', 'الدرس الأول — مقدمة');
  await page.type('textarea[name=content_ar]', 'محتوى الدرس الأول للتجربة.');
  await clickAndWait(page, 'form[action$="/lesson"] button[type=submit]');
  const lessonN = db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?').get(courseId).n;
  must(lessonN === 1, 'lesson added');

  await page.type('form[action$="/quiz"] input[name=title_ar]', 'امتحان التجربة');
  await clickAndWait(page, 'form[action$="/quiz"] button[type=submit]');
  const quizUrl = page.url();
  must(quizUrl.includes('/teach/quiz/'), 'quiz builder opened');
  await page.type('textarea[name=text_ar]', '٢ + ٢ = ؟');
  await page.type('textarea[name=options]', '4\n5\n6\n7');
  await page.type('input[name=correct]', '4');
  await clickAndWait(page, 'aside form button[type=submit]');
  const qN = db.prepare('SELECT COUNT(*) AS n FROM questions WHERE quiz_id = ?').get(Number(quizUrl.split('/').pop())).n;
  must(qN === 1, 'question added to the quiz');

  await go(page, '/teach/course/' + courseId);

  // upload a course file (multipart)
  const tmpFile = '/tmp/dars-upload-test.txt';
  fs.writeFileSync(tmpFile, 'ملخص تجريبي للوحدة الأولى\n1) نقطة أولى\n2) نقطة تانية\n');
  const fileInput = await page.$('input[name=file]');
  must(!!fileInput, 'upload input present in the course editor');
  await fileInput.uploadFile(tmpFile);
  await page.type('form[enctype] input[name=title]', 'ملخص الوحدة الأولى');
  await clickAndWait(page, 'form[enctype] button[type=submit]');
  const mat = db.prepare('SELECT * FROM materials WHERE course_id = ?').get(courseId);
  must(mat && mat.size > 10, 'file uploaded and stored (' + (mat ? mat.size : 0) + ' bytes)');

  await clickAndWait(page, 'form[action$="/publish"] button');
  const pub = db.prepare('SELECT status FROM courses WHERE id = ?').get(courseId);
  must(pub.status === 'published', 'course published');
  await shot(page, '14-teacher-course-editor', { full: true });

  // ---------- 10. admin ----------
  log('10. admin overview');
  await page.evaluate(() => { const f = document.createElement('form'); f.method = 'POST'; f.action = '/logout'; document.body.appendChild(f); f.submit(); });
  await page.waitForNavigation({ waitUntil: 'domcontentloaded' });
  await go(page, '/login');
  await page.type('input[name=email]', 'admin@dars.app');
  await page.type('input[name=password]', 'admin123');
  await clickAndWait(page, '#auth-form button[type=submit]');
  must(page.url().includes('/admin'), 'admin overview loaded');
  await shot(page, '15-admin-overview');
  await go(page, '/admin/users');
  must((await page.$$eval('tbody tr', (e) => e.length)) >= 10, 'admin sees every user');
  await shot(page, '16-admin-users');
  await go(page, '/admin/payments');
  must((await page.$$eval('tbody tr', (e) => e.length)) >= 15, 'admin sees every payment');
  await shot(page, '17-admin-payments');

  // ---------- 11. english / LTR ----------
  log('11. english locale (LTR)');
  await go(page, '/locale/en?next=/');
  must(await page.$eval('html', (el) => el.getAttribute('dir')) === 'ltr', 'english switches the document to LTR');
  await page.evaluate(() => document.fonts.ready);
  await shot(page, '18-landing-en');
  await go(page, '/locale/ar?next=/');

  // ---------- 12. mobile ----------
  log('12. mobile viewport');
  await go(page, '/login');
  await page.type('input[name=email]', 'youssef@student.dars.app');
  await page.type('input[name=password]', 'student123');
  await clickAndWait(page, '#auth-form button[type=submit]');
  // a protected download works for an enrolled student
  const dl = await page.evaluate(async (url) => {
    const r = await fetch(url);
    const t = await r.text();
    return { status: r.status, len: t.length };
  }, BASE + '/files/1');
  must(dl.status === 200 && dl.len > 10, 'enrolled student downloads a course file (HTTP ' + dl.status + ', ' + dl.len + ' bytes)');
  const anon = await page.evaluate(async (url) => {
    const r = await fetch(url, { redirect: 'manual' });
    return r.type === 'opaqueredirect' ? 302 : r.status;
  }, BASE + '/files/1');

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await go(page, '/app');
  await shot(page, '19-mobile-dashboard');

  await browser.close();
  server.kill();

  const http500 = (serverLog.match(/\[error\]/g) || []).length;
  if (http500) problems.push(serverLog.split('\n').filter((l) => l.includes('[error]')).slice(0, 5).join('\n'));
  if (consoleErrors.length) problems.push('browser console errors:\n' + consoleErrors.slice(0, 8).join('\n'));

  console.log('\nScreenshots: ' + steps.length + ' → ' + SHOTS);
  if (problems.length) {
    console.log('\nPROBLEMS (' + problems.length + '):');
    problems.forEach((p) => console.log(' - ' + p));
    process.exitCode = 1;
  } else {
    console.log('\nAll checks passed.');
  }
})().catch((err) => {
  console.error('\nE2E crashed:', err);
  server.kill();
  process.exit(1);
});
