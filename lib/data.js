'use strict';
const { db } = require('./db');

const COURSE_SELECT = `
SELECT c.*, u.name AS teacher_name, u.headline_ar AS teacher_headline_ar, u.headline_en AS teacher_headline_en,
  (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
  (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('active','completed')) AS student_count,
  (SELECT COALESCE(SUM(l.duration_min), 0) FROM lessons l WHERE l.course_id = c.id) AS total_min,
  (SELECT COUNT(*) FROM quizzes q WHERE q.course_id = c.id) AS quiz_count
FROM courses c JOIN users u ON u.id = c.teacher_id`;

function listCourses(opts) {
  const o = opts || {};
  const where = [];
  const params = [];
  if (o.status) { where.push('c.status = ?'); params.push(o.status); }
  if (o.teacherId) { where.push('c.teacher_id = ?'); params.push(o.teacherId); }
  if (o.category && o.category !== 'all') { where.push('c.category = ?'); params.push(o.category); }
  if (o.q) {
    where.push('(c.title_ar LIKE ? OR c.title_en LIKE ? OR c.summary_ar LIKE ? OR u.name LIKE ?)');
    const like = '%' + o.q + '%';
    params.push(like, like, like, like);
  }
  let sql = COURSE_SELECT + (where.length ? ' WHERE ' + where.join(' AND ') : '');
  sql += o.orderBy === 'students' ? ' ORDER BY student_count DESC, c.id DESC' : ' ORDER BY COALESCE(c.published_at, c.created_at) DESC';
  if (o.limit) { sql += ' LIMIT ?'; params.push(o.limit); }
  return db().prepare(sql).all(...params);
}

function getCourse(id) { return db().prepare(COURSE_SELECT + ' WHERE c.id = ?').get(id); }
function getCourseBySlug(slug) { return db().prepare(COURSE_SELECT + ' WHERE c.slug = ?').get(slug); }
function lessonsOf(courseId) { return db().prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY position, id').all(courseId); }
function quizzesOf(courseId) { return db().prepare('SELECT q.*, (SELECT COUNT(*) FROM questions x WHERE x.quiz_id = q.id) AS question_count FROM quizzes q WHERE q.course_id = ? ORDER BY q.id').all(courseId); }
function materialsOf(courseId) { return db().prepare('SELECT * FROM materials WHERE course_id = ? ORDER BY id DESC').all(courseId); }
function questionsOf(quizId) { return db().prepare('SELECT * FROM questions WHERE quiz_id = ? ORDER BY position, id').all(quizId); }

function enrollmentOf(studentId, courseId) {
  return db().prepare('SELECT * FROM enrollments WHERE student_id = ? AND course_id = ?').get(studentId, courseId);
}

function enrollmentsOf(studentId) {
  return db().prepare(`SELECT e.*, c.title_ar, c.title_en, c.slug, c.accent, c.emoji, c.price_cents, c.currency,
      u.name AS teacher_name,
      (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
      (SELECT COUNT(*) FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = c.id AND p.student_id = e.student_id) AS done_count
    FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN users u ON u.id = c.teacher_id
    WHERE e.student_id = ? ORDER BY e.created_at DESC`).all(studentId);
}

function courseProgress(studentId, courseId) {
  const total = db().prepare('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?').get(courseId).n;
  const done = db().prepare('SELECT COUNT(*) AS n FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = ? AND p.student_id = ?').get(courseId, studentId).n;
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

function studentStats(studentId) {
  const courses = db().prepare("SELECT COUNT(*) AS n FROM enrollments WHERE student_id = ? AND status IN ('active','completed')").get(studentId).n;
  const lessonsDone = db().prepare('SELECT COUNT(*) AS n FROM progress WHERE student_id = ?').get(studentId).n;
  const attempts = db().prepare("SELECT COUNT(*) AS n FROM attempts WHERE student_id = ? AND status = 'submitted'").get(studentId).n;
  const avg = db().prepare("SELECT COALESCE(ROUND(AVG(CAST(score AS REAL) / NULLIF(max_score,0) * 100)), 0) AS p FROM attempts WHERE student_id = ? AND status = 'submitted'").get(studentId).p;
  return { courses, lessonsDone, attempts, avg };
}

function teacherStats(teacherId) {
  const revenue = db().prepare(`SELECT COALESCE(SUM(p.amount_cents),0) AS s, COUNT(*) AS n FROM payments p
    JOIN courses c ON c.id = p.course_id WHERE c.teacher_id = ? AND p.status = 'paid'`).get(teacherId);
  const students = db().prepare(`SELECT COUNT(DISTINCT e.student_id) AS n FROM enrollments e JOIN courses c ON c.id = e.course_id
    WHERE c.teacher_id = ? AND e.status IN ('active','completed')`).get(teacherId).n;
  const courses = db().prepare('SELECT COUNT(*) AS n FROM courses WHERE teacher_id = ?').get(teacherId).n;
  const lessons = db().prepare(`SELECT COUNT(*) AS n FROM lessons l JOIN courses c ON c.id = l.course_id WHERE c.teacher_id = ?`).get(teacherId).n;
  return { revenue: revenue.s, sales: revenue.n, students, courses, lessons };
}

function adminStats() {
  const revenue = db().prepare("SELECT COALESCE(SUM(amount_cents),0) AS s, COUNT(*) AS n FROM payments WHERE status = 'paid'").get();
  const users = db().prepare("SELECT COUNT(*) AS n FROM users").get().n;
  const teachers = db().prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'teacher'").get().n;
  const students = db().prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").get().n;
  const courses = db().prepare("SELECT COUNT(*) AS n FROM courses").get().n;
  const published = db().prepare("SELECT COUNT(*) AS n FROM courses WHERE status = 'published'").get().n;
  const enrolls = db().prepare("SELECT COUNT(*) AS n FROM enrollments WHERE status IN ('active','completed')").get().n;
  const attempts = db().prepare("SELECT COUNT(*) AS n FROM attempts WHERE status = 'submitted'").get().n;
  return { revenue: revenue.s, payments: revenue.n, users, teachers, students, courses, published, enrolls, attempts };
}

function revenueByMonth(teacherId) {
  const rows = teacherId
    ? db().prepare(`SELECT substr(p.created_at,1,7) AS m, SUM(p.amount_cents) AS total FROM payments p
        JOIN courses c ON c.id = p.course_id WHERE p.status = 'paid' AND c.teacher_id = ?
        GROUP BY m ORDER BY m DESC LIMIT 6`).all(teacherId)
    : db().prepare(`SELECT substr(created_at,1,7) AS m, SUM(amount_cents) AS total FROM payments
        WHERE status = 'paid' GROUP BY m ORDER BY m DESC LIMIT 6`).all();
  return rows.reverse();
}

function recentActivity(limit, actorId) {
  const lim = limit || 8;
  if (actorId) {
    return db().prepare(`SELECT a.*, u.name AS actor_name FROM activity a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.actor_id = ? ORDER BY a.id DESC LIMIT ?`).all(actorId, lim);
  }
  return db().prepare(`SELECT a.*, u.name AS actor_name FROM activity a LEFT JOIN users u ON u.id = a.actor_id
    ORDER BY a.id DESC LIMIT ?`).all(lim);
}

function topCourses(limit) {
  return db().prepare(COURSE_SELECT + " WHERE c.status = 'published' ORDER BY student_count DESC, c.id DESC LIMIT ?").all(limit || 5);
}

function platformStats() {
  const q = (sql) => db().prepare(sql).get().n;
  return {
    teachers: q("SELECT COUNT(*) AS n FROM users WHERE role = 'teacher'"),
    students: q("SELECT COUNT(*) AS n FROM users WHERE role = 'student'"),
    courses: q("SELECT COUNT(*) AS n FROM courses WHERE status = 'published'"),
    lessons: q('SELECT COUNT(*) AS n FROM lessons'),
    enrolls: q("SELECT COUNT(*) AS n FROM enrollments WHERE status IN ('active','completed')")
  };
}

module.exports = {
  listCourses, getCourse, getCourseBySlug, lessonsOf, quizzesOf, materialsOf, questionsOf,
  enrollmentOf, enrollmentsOf, courseProgress, studentStats, teacherStats, adminStats,
  revenueByMonth, recentActivity, topCourses, platformStats
};
