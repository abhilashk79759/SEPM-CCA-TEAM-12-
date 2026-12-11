import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getPool } from '../db.js';
import { issueToken, requireAuth, requireRole } from '../auth.js';
import { asyncRoute, cleanText, validEmail, validPassword } from '../validation.js';

const router = Router();
const safeStudent = ({ student_id, student_name, email, phone, created_at }) => ({ student_id, student_name, email, phone, created_at });
const safeAdmin = ({ admin_id, admin_name, email, created_at }) => ({ admin_id, admin_name, email, created_at, role: 'admin' });

router.post('/students/register', asyncRoute(async (req, res) => {
  const studentName = cleanText(req.body.student_name ?? req.body.name, 'Full name', 100);
  const email = validEmail(req.body.email);
  const phone = cleanText(req.body.phone, 'Mobile number', 20);
  const digitCount = (phone.match(/\d/g) || []).length;
  if (!/^\+?[\d()\s.-]+$/.test(phone) || digitCount < 7 || digitCount > 15) throw Object.assign(new Error('Enter a valid mobile number.'), { status: 400 });
  const password = validPassword(req.body.password);
  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await getPool().execute(
    'INSERT INTO students (student_name, email, phone, password_hash) VALUES (?, ?, ?, ?)',
    [studentName, email, phone, passwordHash],
  );
  const [rows] = await getPool().execute('SELECT student_id, student_name, email, phone, created_at FROM students WHERE student_id = ?', [result.insertId]);
  const student = safeStudent(rows[0]);
  res.status(201).json({ student, token: issueToken(student.student_id, 'student') });
}));

router.post('/auth/student/login', asyncRoute(async (req, res) => {
  const email = validEmail(req.body.email);
  const password = String(req.body.password ?? '');
  const [rows] = await getPool().execute('SELECT student_id, student_name, email, phone, password_hash, created_at FROM students WHERE email = ? LIMIT 1', [email]);
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) throw Object.assign(new Error('Email or password is incorrect.'), { status: 401 });
  const student = safeStudent(rows[0]);
  res.json({ student, token: issueToken(student.student_id, 'student') });
}));

router.post('/auth/admin/login', asyncRoute(async (req, res) => {
  const email = validEmail(req.body.email);
  const password = String(req.body.password ?? '');
  const [rows] = await getPool().execute('SELECT admin_id, admin_name, email, password_hash, created_at FROM admins WHERE email = ? LIMIT 1', [email]);
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) throw Object.assign(new Error('Email or password is incorrect.'), { status: 401 });
  const admin = safeAdmin(rows[0]);
  res.json({ admin, token: issueToken(admin.admin_id, 'admin') });
}));

router.get('/students/me', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute('SELECT student_id, student_name, email, phone, created_at FROM students WHERE student_id = ?', [req.auth.sub]);
  if (!rows.length) return res.status(404).json({ message: 'Student account not found.' });
  res.json({ student: safeStudent(rows[0]) });
}));

router.get('/students', requireAuth, requireRole('admin'), asyncRoute(async (_req, res) => {
  const [rows] = await getPool().query('SELECT student_id, student_name, email, phone, created_at FROM students ORDER BY student_name LIMIT 1000');
  res.json({ students: rows.map(safeStudent) });
}));

router.get('/students/:id', requireAuth, asyncRoute(async (req, res) => {
  if (req.auth.role !== 'admin' && Number(req.auth.sub) !== Number(req.params.id)) return res.status(403).json({ message: 'You can only view your own student profile.' });
  const [rows] = await getPool().execute('SELECT student_id, student_name, email, phone, created_at FROM students WHERE student_id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ message: 'Student account not found.' });
  res.json({ student: safeStudent(rows[0]) });
}));

router.put('/students/me', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const studentName = cleanText(req.body.student_name ?? req.body.name, 'Full name', 100);
  const phone = cleanText(req.body.phone, 'Mobile number', 20);
  const digitCount = (phone.match(/\d/g) || []).length;
  if (!/^\+?[\d()\s.-]+$/.test(phone) || digitCount < 7 || digitCount > 15) throw Object.assign(new Error('Enter a valid mobile number.'), { status: 400 });
  await getPool().execute('UPDATE students SET student_name = ?, phone = ? WHERE student_id = ?', [studentName, phone, req.auth.sub]);
  const [rows] = await getPool().execute('SELECT student_id, student_name, email, phone, created_at FROM students WHERE student_id = ?', [req.auth.sub]);
  res.json({ student: safeStudent(rows[0]) });
}));

router.post('/students/me/password', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const currentPassword = String(req.body.current_password ?? '');
  const newPassword = validPassword(req.body.new_password);
  if (currentPassword.length < 1 || currentPassword.length > 128) throw Object.assign(new Error('Current password is required.'), { status: 400 });
  if (currentPassword === newPassword) throw Object.assign(new Error('Choose a password different from your current password.'), { status: 400 });
  const [rows] = await getPool().execute('SELECT password_hash FROM students WHERE student_id = ?', [req.auth.sub]);
  if (!rows.length) return res.status(404).json({ message: 'Student account not found.' });
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) throw Object.assign(new Error('Current password is incorrect.'), { status: 401 });
  const hash = await bcrypt.hash(newPassword, 12);
  await getPool().execute('UPDATE students SET password_hash = ? WHERE student_id = ?', [hash, req.auth.sub]);
  res.json({ message: 'Password updated. Sign in again anywhere else you are using this account.' });
}));

export default router;
