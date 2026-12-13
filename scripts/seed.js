'use strict';
// Seeds the demo database: teachers, students, courses, lessons, files, quizzes, enrollments, payments.
// Run: npm run reset   (wipes data/app.db and rebuilds it)
const fs = require('node:fs');
const path = require('node:path');
const { openDb, now } = require('../lib/db');
const { hashPassword } = require('../lib/auth');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'app.db');
const UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads');
const db = openDb(DB_PATH);

const day = 86400000;
const ago = (d, h) => new Date(Date.now() - d * day - (h || 0) * 3600000).toISOString();

function user(name, email, password, role, locale, phone, headline_ar, headline_en, bio) {
  const info = db.prepare(`INSERT INTO users (name, email, password_hash, role, locale, phone, headline_ar, headline_en, bio, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(name, email, hashPassword(password), role, locale || 'ar', phone || '',
    headline_ar || '', headline_en || '', bio || '', ago(120));
  return Number(info.lastInsertRowid);
}

function course(t, c) {
  const info = db.prepare(`INSERT INTO courses (teacher_id, slug, title_ar, title_en, summary_ar, summary_en, description_ar, description_en,
    category, level, price_cents, currency, status, accent, emoji, hours, created_at, published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(t, c.slug, c.title_ar, c.title_en, c.summary_ar || '', c.summary_en || '', c.description_ar || '', c.description_en || '',
      c.category, c.level || 'beginner', c.price_cents || 0, 'EGP', c.status || 'published', c.accent || 'plum', c.emoji || '📘',
      c.hours || 12, c.created || ago(90), (c.status || 'published') === 'published' ? (c.created || ago(88)) : null);
  return Number(info.lastInsertRowid);
}

function lesson(courseId, pos, title_ar, title_en, content, duration, preview, video) {
  db.prepare(`INSERT INTO lessons (course_id, position, title_ar, title_en, content_ar, content_en, video_url, duration_min, is_preview, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(courseId, pos, title_ar, title_en || '', content, '', video || '', duration, preview ? 1 : 0, ago(80 - pos));
}

function material(courseId, title, filename, mime, body) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const stored = 'seed-' + Math.random().toString(16).slice(2, 12) + path.extname(filename);
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), body);
  db.prepare('INSERT INTO materials (course_id, title, filename, stored_name, mime, size, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(courseId, title, filename, stored, mime, Buffer.byteLength(body), ago(40));
}

function quiz(courseId, lessonId, title_ar, pass, limit, questions) {
  const info = db.prepare('INSERT INTO quizzes (course_id, lesson_id, title_ar, pass_score, time_limit_min, status, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(courseId, lessonId || null, title_ar, pass, limit, 'published', ago(35));
  const qid = Number(info.lastInsertRowid);
  questions.forEach((q, i) => {
    db.prepare('INSERT INTO questions (quiz_id, position, type, text_ar, options_json, correct, points, explanation_ar) VALUES (?,?,?,?,?,?,?,?)')
      .run(qid, i + 1, q.type || 'mcq', q.q, JSON.stringify(q.options || []), q.correct, q.points || 1, q.why || '');
  });
  return qid;
}

function enroll(studentId, courseId, status, when) {
  const info = db.prepare('INSERT INTO enrollments (course_id, student_id, status, created_at) VALUES (?,?,?,?)')
    .run(courseId, studentId, status, when || ago(20));
  return Number(info.lastInsertRowid);
}

function payment(enrollmentId, studentId, courseId, amount, method, when, status) {
  db.prepare(`INSERT INTO payments (enrollment_id, student_id, course_id, amount_cents, currency, method, provider, provider_ref, status, created_at, paid_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(enrollmentId, studentId, courseId, amount, 'EGP', method, 'sandbox',
    'SBX-' + Math.random().toString(16).slice(2, 10).toUpperCase(), status || 'paid', when, (status || 'paid') === 'paid' ? when : null);
}

function progress(studentId, courseId, lessonIds) {
  lessonIds.forEach((lid, i) => {
    db.prepare('INSERT OR IGNORE INTO progress (student_id, course_id, lesson_id, completed_at) VALUES (?,?,?,?)')
      .run(studentId, courseId, lid, ago(10 - i));
  });
}

function attempt(quizId, studentId, correctCount, when) {
  const qs = db.prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY position').all(quizId);
  const max = qs.reduce((a, q) => a + q.points, 0);
  const info = db.prepare(`INSERT INTO attempts (quiz_id, student_id, started_at, submitted_at, score, max_score, status, duration_sec)
    VALUES (?,?,?,?,?,?,?,?)`).run(quizId, studentId, when, when, 0, max, 'submitted', 620);
  const aid = Number(info.lastInsertRowid);
  let score = 0;
  qs.forEach((q, i) => {
    const ok = i < correctCount ? 1 : 0;
    if (ok) score += q.points;
    const opts = JSON.parse(q.options_json || '[]');
    const given = ok ? q.correct : (opts.find((o) => o !== q.correct) || '');
    db.prepare('INSERT INTO answers (attempt_id, question_id, given, is_correct, points) VALUES (?,?,?,?,?)')
      .run(aid, q.id, given, ok, ok ? q.points : 0);
  });
  db.prepare('UPDATE attempts SET score = ? WHERE id = ?').run(score, aid);
  return aid;
}

function activity(actorId, action, meta, when) {
  db.prepare('INSERT INTO activity (actor_id, action, meta, created_at) VALUES (?,?,?,?)').run(actorId, action, meta, when);
}

// ---------------- wipe ----------------
db.exec(`DELETE FROM answers; DELETE FROM attempts; DELETE FROM questions; DELETE FROM quizzes; DELETE FROM progress;
DELETE FROM payments; DELETE FROM enrollments; DELETE FROM materials; DELETE FROM lessons; DELETE FROM courses;
DELETE FROM activity; DELETE FROM sessions; DELETE FROM users;`);
try { fs.readdirSync(UPLOAD_DIR).forEach((f) => fs.unlinkSync(path.join(UPLOAD_DIR, f))); } catch (err) { /* no dir yet */ }

// ---------------- users ----------------
const admin = user('إدارة دَرْس', 'admin@dars.app', 'admin123', 'admin', 'ar', '0223456789', 'فريق دَرْس', 'Dars team', 'إدارة المنصة ومتابعة الجودة.');
const mahmoud = user('أ. محمود الشريف', 'mahmoud@dars.app', 'teacher123', 'teacher', 'ar', '01001234567',
  'مدرس فيزياء — الثانوية العامة', 'Physics teacher — Grade 12',
  '١٢ سنة في تدريس الفيزياء للثانوية العامة، وحل امتحانات السنين السابقة خطوة بخطوة.');
const salma = user('أ. سلمى عبد الرحمن', 'salma@dars.app', 'teacher123', 'teacher', 'ar', '01109876543',
  'مدرسة إنجليزي — IELTS', 'English teacher — IELTS',
  'خريجة كلية الألسن، بدرّس الإنجليزي وIELTS من ٨ سنين، وتركيزي على الـSpeaking والـWriting.');
const karim = user('أ. كريم فتحي', 'karim@dars.app', 'teacher123', 'teacher', 'ar', '01207654321',
  'رياضيات وبرمجة', 'Math & programming',
  'مهندس ومدرس، بحب أوصل الفكرة بالرسم والكود قبل القوانين.');

const youssef = user('يوسف عادل', 'youssef@student.dars.app', 'student123', 'student', 'ar', '01011112222');
const maryam = user('مريم حسن', 'maryam@student.dars.app', 'student123', 'student', 'ar', '01022223333');
const omar = user('عمر طارق', 'omar@student.dars.app', 'student123', 'student', 'ar', '01033334444');
const nour = user('نور الهدى سامي', 'nour@student.dars.app', 'student123', 'student', 'ar', '01044445555');
const ahmed = user('أحمد مصطفى', 'ahmed@student.dars.app', 'student123', 'student', 'ar', '01055556666');
const habiba = user('حبيبة إبراهيم', 'habiba@student.dars.app', 'student123', 'student', 'ar', '01066667777');

// ---------------- courses ----------------
const physics = course(mahmoud, {
  slug: 'physics-grade-12', title_ar: 'الفيزياء — الصف الثالث الثانوي', title_en: 'Physics — Grade 12',
  summary_ar: 'المنهج كامل بالشرح وحل مسائل امتحانات السنين السابقة، وحدة وحدة.',
  summary_en: 'The full Grade 12 physics curriculum with worked past-paper problems.',
  description_ar: 'الكورس ده بيغطي منهج الفيزياء للثانوية العامة كامل: الكهربية الساكنة، التيار الكهربي، المغناطيسية، والحث الكهرومغناطيسي. كل وحدة فيها شرح مفهوم الأول وبعدين مسائل متدرجة من السهل للامتحان، وفي آخر كل وحدة امتحان بتصحيح فوري بتشوف فيه غلطك فين بالظبط.\n\nالملفات المرفوعة فيها ملخصات الوحدات وأوراق مسائل إضافية، وتقدر ترجع لأي درس في أي وقت.',
  description_en: 'Full Grade 12 physics: electrostatics, current, magnetism and electromagnetic induction.',
  category: 'physics', level: 'advanced', price_cents: 45000, accent: 'plum', emoji: '🧪', hours: 18, created: ago(88)
});
const physics2 = course(mahmoud, {
  slug: 'physics-electricity-review', title_ar: 'مراجعة الكهربية والمغناطيسية', title_en: 'Electricity & magnetism review',
  summary_ar: 'مراجعة مركزة على أصعب بابين في المنهج، بمسائل امتحانات محلولة.',
  summary_en: 'A focused review of the two hardest chapters, with solved exam problems.',
  description_ar: 'مراجعة نهائية لبابي الكهربية والمغناطيسية: القوانين الأساسية، الأفخاخ اللي بتتكرر في الامتحان، وأسئلة الاختيار من متعدد اللي بتاخد وقت.',
  category: 'physics', level: 'intermediate', price_cents: 30000, accent: 'sky', emoji: '⚡', hours: 8, created: ago(60)
});
const ielts = course(salma, {
  slug: 'ielts-preparation', title_ar: 'اللغة الإنجليزية — IELTS Preparation', title_en: 'IELTS Preparation',
  summary_ar: 'خطة ٦ أسابيع للـIELTS: استراتيجيات الأقسام الأربعة وامتحانات محاكاة.',
  summary_en: 'A 6-week IELTS plan: strategies for all four sections plus mock tests.',
  description_ar: 'الكورس مبني على خطة واضحة: أسبوع للـListening، أسبوعين للـReading، أسبوع للـWriting Task 1 وTask 2، وأسبوعين للـSpeaking. كل قسم فيه استراتيجية واضحة وامتحان محاكاة بدرجة وتقييم.\n\nمناسب للي مستواه Intermediate وفوق وعايز درجة 6.5 أو أعلى.',
  category: 'english', level: 'intermediate', price_cents: 60000, accent: 'mint', emoji: '🔤', hours: 22, created: ago(75)
});
const grammar = course(salma, {
  slug: 'english-grammar-basics', title_ar: 'قواعد الإنجليزي من الصفر', title_en: 'English grammar from scratch',
  summary_ar: 'أساسيات القواعد في ٣ دروس قصيرة — مجانًا.',
  summary_en: 'Grammar basics in three short lessons — free.',
  description_ar: 'كورس مجاني قصير للطلبة اللي محتاجين يبنوا أساس: الأزمنة، حروف الجر، وبناء الجملة. اتفرج وابدأ، وبعدها انتقل لكورس الـIELTS.',
  category: 'english', level: 'beginner', price_cents: 0, accent: 'saffron', emoji: '📘', hours: 3, created: ago(50)
});
const math = course(karim, {
  slug: 'calculus-grade-12', title_ar: 'الرياضيات — التفاضل والتكامل', title_en: 'Calculus — Grade 12',
  summary_ar: 'النهايات والاشتقاق والتكامل بشرح مبسط ومسائل متدرجة.',
  summary_en: 'Limits, derivatives and integration explained simply with graded problems.',
  description_ar: 'بنبدأ من النهايات، بعدين الاشتقاق وقواعده، وبعدين التكامل وتطبيقاته. كل درس فيه أمثلة محلولة وبعده مسائل تحلها لوحدك، وامتحان في آخر الكورس.',
  category: 'math', level: 'advanced', price_cents: 50000, accent: 'coral', emoji: '📐', hours: 16, created: ago(70)
});
const python = course(karim, {
  slug: 'python-basics', title_ar: 'أساسيات البرمجة بـ Python', title_en: 'Programming basics with Python',
  summary_ar: 'من أول سطر كود لحد ما تبني برنامج صغير بيشتغل فعلًا.',
  summary_en: 'From your first line of code to a small program that actually runs.',
  description_ar: 'كورس عملي بالكامل: المتغيرات، الشروط، اللوب، الدوال، وبعدين مشروع صغير في الآخر. مفيش حفظ — كل حاجة بتكتبها بإيدك.',
  category: 'programming', level: 'beginner', price_cents: 35000, accent: 'plum', emoji: '💻', hours: 10, created: ago(45)
});
const chemDraft = course(mahmoud, {
  slug: 'organic-chemistry-draft', title_ar: 'الكيمياء العضوية', title_en: 'Organic chemistry',
  summary_ar: 'مسودة — جاري تجهيز الدروس.',
  summary_en: 'Draft — lessons in progress.',
  description_ar: 'مسودة كورس الكيمياء العضوية.',
  category: 'chemistry', level: 'advanced', price_cents: 40000, accent: 'mint', emoji: '🧬', hours: 12, status: 'draft', created: ago(6)
});

// ---------------- lessons ----------------
lesson(physics, 1, 'الشحنة الكهربية وقانون كولوم', 'Electric charge and Coulomb law',
  'الشحنة الكهربية خاصية أساسية للمادة، ووحدة قياسها الكولوم (C). فيه نوعين: موجبة وسالبة، والشرط الأساسي إن الشحنات المتشابهة تتنافر والمختلفة تتجاذب.\n\nقانون كولوم بيوصف القوة بين شحنتين نقطيتين:\nق = k × (ش١ × ش٢) ÷ ف²\n\nحيث k ثابت كولوم ويساوي 9 × 10⁹ نيوتن·م²/كولوم²، و ف هي المسافة بين الشحنتين بالمتر.\n\nنقطة مهمة في المسائل: لو المسافة اتضاعفت، القوة تبقى الربع، لأن العلاقة عكسية مع مربع المسافة. ولو الشحنة اتضاعفت القوة بتتضاعف.\n\nتمرين: شحنتان 2 ميكروكولوم و3 ميكروكولوم بينهم 30 سم في الهواء. احسب القوة بينهم، وحدد نوعها (تجاذب أم تنافر).',
  24, true, 'https://example.com/physics/lesson-1');
lesson(physics, 2, 'المجال الكهربي وخطوط المجال', 'Electric field and field lines',
  'المجال الكهربي هو المنطقة اللي حول الشحنة اللي بتظهر فيها قوة كهربية على أي شحنة تانية. شدته بتساوي القوة على وحدة الشحنة، ووحدتها نيوتن/كولوم.\n\nخطوط المجال بتخرج من الشحنة الموجبة وتدخل في السالبة، وكثافتها بتعبر عن شدة المجال. الخطوط عمرها ما بتتقاطع، لأن النقطة الواحدة مينفعش يكون لها اتجاهين للمجال.\n\nفي الموصل المعدني في حالة الاتزان، المجال جوّه بيساوي صفر، وكل الشحنة بتتوزع على السطح الخارجي.',
  21, false);
lesson(physics, 3, 'الجهد الكهربي وفرق الجهد', 'Electric potential and potential difference',
  'الجهد الكهربي في نقطة هو الشغل المبذول لنقل وحدة شحنة موجبة من المالانهاية للنقطة دي. وفرق الجهد بين نقطتين هو الشغل على وحدة الشحنة للانتقال بينهم، ووحدته الفولت.\n\nالعلاقة المهمة: فرق الجهد = شدة المجال × المسافة (في مجال منتظم).\n\nالمكثف بيخزن شحنة على لوحين، وسعته بتتوقف على المساحة والمسافة بين اللوحين ونوع العازل. لو المسافة قلت، السعة بتزيد.',
  19, false);
lesson(physics, 4, 'التيار الكهربي وقانون أوم', 'Current and Ohm law',
  'التيار الكهربي هو معدل مرور الشحنة في مقطع الموصل، ووحدته الأمبير. اتجاه التيار الاصطلاحي عكس اتجاه حركة الإلكترونات.\n\nقانون أوم: ج = ت × م، حيث ج فرق الجهد، ت التيار، م المقاومة بالأوم.\n\nالمقاومات على التوالي بتجمع: م = م١ + م٢. وعلى التوازي: 1/م = 1/م١ + 1/م٢. ده أكتر مكان بيغلط فيه الطلبة في الامتحان.',
  26, false);
lesson(physics, 5, 'دوائر التوالي والتوازي', 'Series and parallel circuits',
  'في التوالي التيار ثابت في كل المقاومات وفرق الجهد بيتوزع. في التوازي فرق الجهد ثابت والتيار بيتوزع.\n\nخطوات حل أي دائرة: ارسم، حدد التوالي والتوازي، احسب المقاومة المكافئة، بعدين التيار الكلي، وبعدها ارجع لكل فرع.\n\nبنحل في الدرس ٦ مسائل من امتحانات السنين السابقة بالخطوات دي.',
  23, false);
lesson(physics, 6, 'المغناطيسية والحث الكهرومغناطيسي', 'Magnetism and electromagnetic induction',
  'المجال المغناطيسي بيتولد حول سلك شايل تيار، وكثافة الفيض بتزيد مع التيار وتقل مع البعد.\n\nقاعدة اليد اليمنى بتحدد اتجاه المجال، وقاعدة فلمنج بتحدد اتجاه القوة على سلك في مجال.\n\nالحث الكهرومغناطيسي: تغير الفيض المغناطيسي في ملف بيولّد قوة دافعة حثية، وده أساس الدينامو والموتور.',
  25, false);

lesson(physics2, 1, 'القوانين اللي بتتكرر كل سنة', '', 'ملخص القوانين الأساسية في الكهربية والمغناطيسية في صفحة واحدة، مع الوحدات والرموز.', 15, true);
lesson(physics2, 2, 'أفخاخ أسئلة الاختيار من متعدد', '', 'أشهر ١٢ فخ في أسئلة الاختيار: الوحدات، الإشارات، والمسافة بالمتر ولا بالسنتيمتر.', 18, false);
lesson(physics2, 3, 'مسائل محلولة — كهربية', '', '٨ مسائل محلولة خطوة بخطوة على المكثفات والدوائر.', 22, false);
lesson(physics2, 4, 'مسائل محلولة — مغناطيسية', '', '٦ مسائل على المجال المغناطيسي والحث، بنفس ترتيب الامتحان.', 20, false);

lesson(ielts, 1, 'شكل الامتحان ودرجة كل قسم', 'Test format and band scores',
  'الامتحان أربع أقسام: Listening (30 دقيقة)، Reading (60 دقيقة)، Writing (60 دقيقة)، Speaking (11-14 دقيقة).\n\nالدرجة من 9. الفرق بين 6.5 و7 غالبًا بيكون في الـWriting، وده اللي هنشتغل عليه أكتر.\n\nالخطة: امتحان محاكاة كامل في الأول عشان نعرف نقطة البداية، وبعدين نشتغل على أضعف قسم.',
  18, true);
lesson(ielts, 2, 'استراتيجيات Listening', 'Listening strategies',
  'أهم حاجة: اقرأ الأسئلة قبل ما يشتغل الصوت. حدد الكلمة المفتاحية ونوع الإجابة المطلوبة (رقم، اسم، عنوان).\n\nالامتحان بيلعب الصوت مرة واحدة، فلو فوّت إجابة سيبتها وكمّلت — مش هترجع.\n\nتدريب: ٤ تسجيلات بأنواع الأسئلة المختلفة مع الإجابات.',
  24, false);
lesson(ielts, 3, 'Reading — إدارة الوقت', 'Reading time management',
  'عندك ٦٠ دقيقة لـ٤٠ سؤال و٣ نصوص. القاعدة: ٢٠ دقيقة للنص الأول والثاني، و٢٠ للأخير.\n\nمتبدأش بقراءة النص كامل. اقرأ الأسئلة، بعدين دوّر على الكلمات المفتاحية (skim & scan).\n\nأسئلة True/False/Not Given هي أكتر نوع بيضيّع وقت — هنحلها بطريقة محددة.',
  26, false);
lesson(ielts, 4, 'Writing Task 2 — بناء المقال', 'Writing Task 2 structure',
  'Task 2 = 250 كلمة في 40 دقيقة، ووزنه أكبر من Task 1.\n\nالهيكل: مقدمة (paraphrase السؤال + رأيك)، جسم أول (فكرة + مثال)، جسم تاني (فكرة + مثال)، خاتمة.\n\nبنحلل ٣ مقالات بدرجات 7 و8 ونشوف الفرق في المفردات والترابط.',
  28, false);
lesson(ielts, 5, 'Speaking — Part 2 cue card', 'Speaking part 2',
  'عندك دقيقة تحضير ودقيقتين كلام. استغل الدقيقة في كتابة ٤-٥ كلمات مفتاحية بس، مش جُمل كاملة.\n\nالبنية: مقدمة قصيرة، بعدين تفاصيل، وبعدين رأي/إحساس في الآخر.\n\nتسجيلات لطلبة بدرجات مختلفة مع تعليق على كل واحد.',
  22, false);

lesson(grammar, 1, 'الأزمنة الأساسية', '', 'المضارع البسيط والمستمر، والماضي البسيط. متى نستخدم كل زمن وإزاي نكوّن السؤال والنفي.', 12, true);
lesson(grammar, 2, 'حروف الجر في المكان والزمان', '', 'in / on / at — القاعدة اللي بتخليك تختار صح من غير حفظ.', 11, false);
lesson(grammar, 3, 'بناء الجملة الإنجليزية', '', 'ترتيب الجملة: فاعل + فعل + مفعول، وإزاي تضيف صفات وظروف من غير ما تكسر الترتيب.', 13, false);

lesson(math, 1, 'النهايات — المفهوم الأول', '', 'النهاية هي القيمة اللي الدالة بتقرب لها. بنبدأ بالتعويض المباشر، وبعدين التحليل، وبعدين قاعدة لوبيتال.', 22, true);
lesson(math, 2, 'قواعد الاشتقاق', '', 'اشتقاق كثيرات الحدود، الضرب والقسمة، وقاعدة السلسلة مع أمثلة على كل واحدة.', 25, false);
lesson(math, 3, 'تطبيقات الاشتقاق', '', 'القيم العظمى والصغرى، ونقاط الانقلاب، ورسم المنحنى.', 24, false);
lesson(math, 4, 'التكامل غير المحدود', '', 'التكامل كعملية عكسية للاشتقاق، والتكامل بالتعويض.', 23, false);
lesson(math, 5, 'التكامل المحدود والمساحات', '', 'حساب المساحة تحت المنحنى، والفرق بين التكامل المحدود وغير المحدود.', 21, false);

lesson(python, 1, 'المتغيرات والطباعة', '', 'أول برنامج: تطبع اسمك، وتتعلم المتغيرات وأنواع البيانات (نص، رقم، منطقي).', 16, true);
lesson(python, 2, 'الشروط واللوب', '', 'if / elif / else، وfor / while. هتكتب برنامج بيعد من ١ لـ١٠ ويطبع الأعداد الزوجية بس.', 20, false);
lesson(python, 3, 'الدوال والقوائم', '', 'تعريف دالة، باراميترات، وreturn. وبعدين القوائم والعمليات عليها.', 22, false);
lesson(python, 4, 'مشروع صغير — برنامج المصاريف', '', 'هنبني برنامج بيسجل مصاريفك اليومية ويطبع الإجمالي، خطوة بخطوة.', 26, false);

// ---------------- materials ----------------
material(physics, 'ملخص الوحدة الأولى — الكهربية الساكنة', 'physics-unit1-summary.pdf', 'application/pdf',
  'ملخص الوحدة الأولى\n\n1. قانون كولوم: ق = k ش1 ش2 / ف2\n2. المجال الكهربي: شدة المجال = القوة / الشحنة\n3. الجهد الكهربي = الشغل / الشحنة\n4. المكثف: السعة = الشحنة / فرق الجهد\n');
material(physics, 'مسائل إضافية على الدوائر', 'physics-circuits-problems.txt', 'text/plain',
  'مسائل إضافية\n\n1) ثلاثة مقاومات 2، 3، 6 أوم على التوازي. احسب المقاومة المكافئة.\n2) بطارية 12 فولت ومقاومة 4 أوم. احسب التيار والقدرة المستهلكة.\n3) مكثف 10 ميكروفاراد على فرق جهد 100 فولت. احسب الشحنة المخزنة.\n');
material(ielts, 'قائمة مفردات Task 2 — 120 كلمة', 'ielts-task2-vocab.pdf', 'application/pdf',
  'IELTS Task 2 vocabulary list\n\n1. significant\n2. crucial\n3. phenomenon\n4. inevitable\n5. mitigate\n');
material(math, 'ورقة قوانين التفاضل والتكامل', 'calculus-formulas.txt', 'text/plain',
  'قوانين التفاضل والتكامل\n\n(x^n)\' = n x^(n-1)\n(sin x)\' = cos x\n(cos x)\' = -sin x\n(e^x)\' = e^x\n∫ x^n dx = x^(n+1)/(n+1) + C\n');

// ---------------- quizzes ----------------
const qPhysics = quiz(physics, null, 'امتحان الوحدة الأولى — الكهربية', 60, 15, [
  { q: 'وحدة قياس الشحنة الكهربية هي:', options: ['الكولوم', 'الأمبير', 'الفولت', 'الأوم'], correct: 'الكولوم', why: 'الكولوم (C) هو وحدة الشحنة، والأمبير وحدة التيار.' },
  { q: 'لو المسافة بين شحنتين اتضاعفت، القوة الكهربية بينهم:', options: ['تقل للنصف', 'تقل للربع', 'تتضاعف', 'تفضل زي ما هي'], correct: 'تقل للربع', why: 'قانون كولوم: القوة عكسية مع مربع المسافة.' },
  { q: 'خطوط المجال الكهربي بتخرج من الشحنة:', options: ['السالبة', 'الموجبة', 'المتعادلة', 'الاتجاه مش مهم'], correct: 'الموجبة', why: 'اصطلاحًا خطوط المجال تخرج من الموجبة وتدخل في السالبة.' },
  { q: 'المجال الكهربي داخل موصل معدني في حالة اتزان يساوي:', options: ['صفر', 'قيمة عظمى', 'قيمة سالبة', 'لا نهائي'], correct: 'صفر', why: 'الشحنة بتتوزع على السطح الخارجي والمجال الداخلي بصفر.' },
  { q: 'قانون أوم بيربط بين:', options: ['الجهد والتيار والمقاومة', 'الشحنة والمسافة', 'القدرة والزمن', 'الفيض والمساحة'], correct: 'الجهد والتيار والمقاومة', why: 'ج = ت × م.' },
  { q: 'وحد قياس المقاومة الكهربية هي:', options: ['الأوم', 'الفولت', 'الواط', 'الفاراد'], correct: 'الأوم', why: 'المقاومة بالأوم Ω.' }
]);

const qMath = quiz(math, null, 'امتحان النهايات والاشتقاق', 60, 20, [
  { q: 'نهاية (x² - 1)/(x - 1) لما x تقرب من 1 تساوي:', options: ['2', '1', '0', 'غير موجودة'], correct: '2', why: 'بالتحليل: (x-1)(x+1)/(x-1) = x+1، وبالتعويض = 2.' },
  { q: 'مشتقة x³ هي:', options: ['3x²', 'x²', '3x', 'x⁴/4'], correct: '3x²', why: 'قاعدة القوة: n x^(n-1).' },
  { q: 'مشتقة sin x هي:', options: ['cos x', '-cos x', 'sin x', '-sin x'], correct: 'cos x' },
  { q: 'تكامل x dx يساوي:', options: ['x²/2 + C', 'x² + C', '2x + C', 'x + C'], correct: 'x²/2 + C', why: 'قاعدة التكامل: x^(n+1)/(n+1).' },
  { q: 'الدالة بتوصل لقيمة عظمى لما المشتقة الأولى:', options: ['تساوي صفر وتتغير من موجب لسالب', 'تساوي صفر وتتغير من سالب لموجب', 'تكون موجبة دائمًا', 'مش موجودة'], correct: 'تساوي صفر وتتغير من موجب لسالب' }
]);

const qPython = quiz(python, null, 'كويز سريع — أساسيات Python', 50, 0, [
  { q: 'إزاي تطبع نص في Python؟', options: ['print("hello")', 'echo "hello"', 'console.log("hello")', 'write("hello")'], correct: 'print("hello")' },
  { q: 'ناتج 7 // 2 في Python هو:', options: ['3', '3.5', '4', '2'], correct: '3', why: '// هي القسمة الصحيحة بدون كسر.' },
  { q: 'أنهي نوع بيانات بيخزن True أو False؟', options: ['bool', 'int', 'str', 'list'], correct: 'bool' },
  { q: 'الدالة بتبدأ بكلمة:', options: ['def', 'function', 'fun', 'lambda'], correct: 'def' }
]);

const qIelts = quiz(ielts, null, 'Mock test — Reading & Writing', 65, 30, [
  { q: 'كام دقيقة عندك في قسم Reading؟', options: ['60 دقيقة', '30 دقيقة', '45 دقيقة', '90 دقيقة'], correct: '60 دقيقة' },
  { q: 'أقل عدد كلمات مقبول في Writing Task 2:', options: ['250 كلمة', '150 كلمة', '200 كلمة', '300 كلمة'], correct: '250 كلمة', why: 'أقل من 250 كلمة بيتخصم منك درجات.' },
  { q: 'True / False / Not Given — إمتى تختار Not Given؟', options: ['لما المعلومة مش موجودة في النص خالص', 'لما المعلومة غلط', 'لما المعلومة صح', 'لما السؤال صعب'], correct: 'لما المعلومة مش موجودة في النص خالص' },
  { q: 'الدرجة النهائية للـIELTS من:', options: ['9', '10', '100', '120'], correct: '9' }
]);

const qGrammar = quiz(grammar, null, 'كويز الأزمنة', 50, 10, [
  { q: 'I ___ to school every day.', options: ['go', 'goes', 'going', 'gone'], correct: 'go' },
  { q: 'She ___ TV when I called.', options: ['was watching', 'watches', 'watch', 'is watching'], correct: 'was watching' },
  { q: '___ you like coffee?', options: ['Do', 'Does', 'Are', 'Is'], correct: 'Do' }
]);

// ---------------- enrollments + payments ----------------
const e1 = enroll(youssef, physics, 'active', ago(30)); payment(e1, youssef, physics, 45000, 'card', ago(30));
const e2 = enroll(youssef, ielts, 'active', ago(18)); payment(e2, youssef, ielts, 60000, 'fawry', ago(18));
const e3 = enroll(youssef, grammar, 'active', ago(12)); payment(e3, youssef, grammar, 0, 'free', ago(12));
const e4 = enroll(youssef, python, 'active', ago(4)); payment(e4, youssef, python, 35000, 'wallet', ago(4));

const e5 = enroll(maryam, physics, 'active', ago(45)); payment(e5, maryam, physics, 45000, 'card', ago(45));
const e6 = enroll(maryam, math, 'active', ago(40)); payment(e6, maryam, math, 50000, 'card', ago(40));
const e7 = enroll(maryam, ielts, 'active', ago(9)); payment(e7, maryam, ielts, 60000, 'card', ago(9));

const e8 = enroll(omar, physics, 'active', ago(75)); payment(e8, omar, physics, 45000, 'card', ago(75));
const e9 = enroll(omar, physics2, 'active', ago(35)); payment(e9, omar, physics2, 30000, 'fawry', ago(35));
const e10 = enroll(omar, math, 'active', ago(22)); payment(e10, omar, math, 50000, 'card', ago(22));

const e11 = enroll(nour, ielts, 'active', ago(28)); payment(e11, nour, ielts, 60000, 'card', ago(28));
const e12 = enroll(nour, grammar, 'active', ago(27)); payment(e12, nour, grammar, 0, 'free', ago(27));
const e13 = enroll(nour, python, 'active', ago(15)); payment(e13, nour, python, 35000, 'wallet', ago(15));

const e14 = enroll(ahmed, python, 'active', ago(20)); payment(e14, ahmed, python, 35000, 'card', ago(20));
const e15 = enroll(ahmed, math, 'active', ago(60)); payment(e15, ahmed, math, 50000, 'card', ago(60));

const e16 = enroll(habiba, ielts, 'active', ago(50)); payment(e16, habiba, ielts, 60000, 'fawry', ago(50));
const e17 = enroll(habiba, physics, 'active', ago(80)); payment(e17, habiba, physics, 45000, 'card', ago(80));
const e18 = enroll(habiba, physics2, 'active', ago(10)); payment(e18, habiba, physics2, 30000, 'card', ago(10));

// one pending payment (student started checkout, did not finish)
const e19 = enroll(omar, python, 'pending', ago(1));
payment(e19, omar, python, 35000, 'card', ago(1), 'pending');

// ---------------- progress ----------------
const physLessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(physics).map((r) => r.id);
const ieltsLessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(ielts).map((r) => r.id);
const mathLessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(math).map((r) => r.id);
const pyLessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(python).map((r) => r.id);
const gramLessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(grammar).map((r) => r.id);
const phys2Lessons = db.prepare('SELECT id FROM lessons WHERE course_id = ? ORDER BY position').all(physics2).map((r) => r.id);

progress(youssef, physics, physLessons.slice(0, 4));
progress(youssef, ielts, ieltsLessons.slice(0, 2));
progress(youssef, grammar, gramLessons);
progress(youssef, python, pyLessons.slice(0, 1));
progress(maryam, physics, physLessons);
progress(maryam, math, mathLessons.slice(0, 3));
progress(maryam, ielts, ieltsLessons.slice(0, 4));
progress(omar, physics, physLessons.slice(0, 2));
progress(omar, physics2, phys2Lessons.slice(0, 3));
progress(omar, math, mathLessons.slice(0, 1));
progress(nour, ielts, ieltsLessons.slice(0, 3));
progress(nour, grammar, gramLessons.slice(0, 2));
progress(nour, python, pyLessons.slice(0, 2));
progress(ahmed, python, pyLessons);
progress(ahmed, math, mathLessons.slice(0, 4));
progress(habiba, ielts, ieltsLessons);
progress(habiba, physics, physLessons.slice(0, 5));
progress(habiba, physics2, phys2Lessons);

// ---------------- attempts ----------------
attempt(qPhysics, youssef, 5, ago(6, 3));
attempt(qPhysics, maryam, 6, ago(20, 5));
attempt(qPhysics, omar, 3, ago(12, 2));
attempt(qPhysics, habiba, 4, ago(30, 1));
attempt(qIelts, youssef, 3, ago(3, 6));
attempt(qIelts, maryam, 4, ago(5, 4));
attempt(qIelts, nour, 3, ago(8, 2));
attempt(qIelts, habiba, 4, ago(15, 3));
attempt(qMath, maryam, 4, ago(9, 1));
attempt(qMath, omar, 2, ago(4, 5));
attempt(qMath, ahmed, 3, ago(18, 2));
attempt(qPython, ahmed, 4, ago(7, 3));
attempt(qPython, nour, 3, ago(11, 1));
attempt(qGrammar, youssef, 3, ago(10, 2));

// ---------------- activity ----------------
activity(youssef, 'payment_paid', '450 ج.م via card', ago(30));
activity(youssef, 'quiz_submit', 'امتحان الوحدة الأولى — الكهربية: 5/6', ago(6, 3));
activity(youssef, 'lesson_complete', 'الجهد الكهربي وفرق الجهد', ago(7));
activity(youssef, 'payment_paid', '60 ج.م via fawry', ago(18));
activity(youssef, 'quiz_submit', 'Mock test — Reading & Writing: 3/4', ago(3, 6));
activity(maryam, 'quiz_submit', 'امتحان النهايات والاشتقاق: 4/5', ago(9, 1));
activity(mahmoud, 'course_publish', 'الفيزياء — الصف الثالث الثانوي', ago(88));
activity(mahmoud, 'lesson_create', 'المغناطيسية والحث الكهرومغناطيسي', ago(40));
activity(salma, 'course_publish', 'التحضير لامتحان IELTS', ago(75));
activity(karim, 'course_create', 'أساسيات البرمجة بـ Python', ago(45));
activity(admin, 'role_change', 'omar@student.dars.app → student', ago(2));

console.log('Seed complete.');
console.log('Users: 1 admin, 3 teachers, 6 students');
console.log('Courses:', db.prepare('SELECT COUNT(*) AS n FROM courses').get().n,
  '| Lessons:', db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n,
  '| Quizzes:', db.prepare('SELECT COUNT(*) AS n FROM quizzes').get().n,
  '| Questions:', db.prepare('SELECT COUNT(*) AS n FROM questions').get().n,
  '| Payments:', db.prepare('SELECT COUNT(*) AS n FROM payments').get().n,
  '| Attempts:', db.prepare('SELECT COUNT(*) AS n FROM attempts').get().n);
