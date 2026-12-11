import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
import { getPool } from '../db.js';
import { createNotification } from '../notifications.js';
import { getOrderInternalId } from '../orderRepository.js';
import { asyncRoute, cleanText, validPositiveInteger } from '../validation.js';

const router = Router();
const studentOnly = [requireAuth, requireRole('student')];
const adminOnly = [requireAuth, requireRole('admin')];

router.get('/notifications', ...studentOnly, asyncRoute(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const [notifications] = await getPool().execute(
    `SELECT notification_id, student_id, o.order_code AS order_id, title, message,
      notification_type, is_read, created_at
     FROM notifications n LEFT JOIN orders o ON o.order_id = n.order_id
     WHERE n.student_id = ? ORDER BY n.created_at DESC, n.notification_id DESC LIMIT ?`, [req.auth.sub, limit],
  );
  const [[count]] = await getPool().execute('SELECT COUNT(*) AS unread_count FROM notifications WHERE student_id = ? AND is_read = FALSE', [req.auth.sub]);
  res.json({ notifications, unread_count: Number(count.unread_count) });
}));

router.get('/notifications/unread-count', ...studentOnly, asyncRoute(async (req, res) => {
  const [[row]] = await getPool().execute('SELECT COUNT(*) AS unread_count FROM notifications WHERE student_id = ? AND is_read = FALSE', [req.auth.sub]);
  res.json({ unread_count: Number(row.unread_count) });
}));

router.patch('/notifications/read-all', ...studentOnly, asyncRoute(async (req, res) => {
  const [result] = await getPool().execute('UPDATE notifications SET is_read = TRUE WHERE student_id = ? AND is_read = FALSE', [req.auth.sub]);
  res.json({ updated: result.affectedRows });
}));

router.patch('/notifications/:id/read', ...studentOnly, asyncRoute(async (req, res) => {
  const id = validPositiveInteger(req.params.id, 'Notification id', Number.MAX_SAFE_INTEGER);
  const [result] = await getPool().execute('UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND student_id = ?', [id, req.auth.sub]);
  if (!result.affectedRows) {
    const [rows] = await getPool().execute('SELECT notification_id FROM notifications WHERE notification_id = ? AND student_id = ?', [id, req.auth.sub]);
    if (!rows.length) return res.status(404).json({ message: 'Notification not found.' });
  }
  res.json({ notification_id: id, is_read: true });
}));

router.delete('/notifications/:id', ...studentOnly, asyncRoute(async (req, res) => {
  const id = validPositiveInteger(req.params.id, 'Notification id', Number.MAX_SAFE_INTEGER);
  const [result] = await getPool().execute('DELETE FROM notifications WHERE notification_id = ? AND student_id = ?', [id, req.auth.sub]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Notification not found.' });
  res.status(204).end();
}));

router.post('/notifications', ...adminOnly, asyncRoute(async (req, res) => {
  const studentId = validPositiveInteger(req.body.student_id, 'Student id', Number.MAX_SAFE_INTEGER);
  const title = cleanText(req.body.title, 'Notification title', 120);
  const message = cleanText(req.body.message, 'Notification message', 500);
  let orderId = null;
  if (req.body.order_id != null && String(req.body.order_id).trim()) {
    orderId = await getOrderInternalId(req.body.order_id);
    if (!orderId) return res.status(404).json({ message: 'Order not found.' });
    const [[order]] = await getPool().execute('SELECT student_id FROM orders WHERE order_id = ?', [orderId]);
    if (Number(order.student_id) !== studentId) return res.status(400).json({ message: 'The order does not belong to the selected student.' });
  }
  const [[student]] = await getPool().execute('SELECT student_id FROM students WHERE student_id = ?', [studentId]);
  if (!student) return res.status(404).json({ message: 'Student not found.' });
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    await createNotification(connection, { studentId, orderId, title, message, type: 'admin_notice' });
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  res.status(201).json({ message: 'Notification created.' });
}));

router.get('/admin/notifications', ...adminOnly, asyncRoute(async (_req, res) => {
  const [notifications] = await getPool().query(
    `SELECT n.notification_id, n.student_id, s.student_name, o.order_code AS order_id,
      n.title, n.message, n.notification_type, n.is_read, n.created_at
     FROM notifications n JOIN students s ON s.student_id = n.student_id
     LEFT JOIN orders o ON o.order_id = n.order_id
     ORDER BY n.created_at DESC, n.notification_id DESC LIMIT 100`,
  );
  res.json({ notifications });
}));

export default router;
