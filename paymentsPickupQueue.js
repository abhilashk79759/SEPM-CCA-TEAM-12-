import { Router } from 'express';
import { authUser, requireAuth, requireRole } from '../auth.js';
import { getPool } from '../db.js';
import { getOrderInternalId } from '../orderRepository.js';
import { asyncRoute, cleanText, validMoney } from '../validation.js';

const router = Router();
const PAYMENT_METHODS = ['UPI', 'Debit Card', 'Credit Card', 'Net Banking', 'Cash on Pickup'];
const PICKUP_SLOTS = ['11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM', '2:00 PM'];
const ACTIVE_QUEUE = ['Waiting', 'Confirmed', 'Accepted', 'Preparing', 'Ready for Pickup'];

router.post('/payments', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const method = cleanText(req.body.payment_method, 'Payment method', 30);
  if (!PAYMENT_METHODS.includes(method)) throw Object.assign(new Error('Choose a supported payment method.'), { status: 400 });
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const orderId = await getOrderInternalId(req.body.order_id, connection);
    if (!orderId) { await connection.rollback(); return res.status(404).json({ message: 'Order not found.' }); }
    const [[orders]] = await connection.execute('SELECT total_amount, student_id, order_status FROM orders WHERE order_id = ? FOR UPDATE', [orderId]);
    if (Number(orders.student_id) !== Number(req.auth.sub)) { await connection.rollback(); return res.status(403).json({ message: 'This order does not belong to your account.' }); }
    if (orders.order_status !== 'Pending') throw Object.assign(new Error('A payment record can only be created while the order is pending.'), { status: 409 });
    const [[existing]] = await connection.execute('SELECT payment_id, payment_method, amount, payment_status, payment_date FROM payments WHERE order_id = ? LIMIT 1 FOR UPDATE', [orderId]);
    if (existing) {
      await connection.commit();
      return res.json({ payment: { ...existing, order_id: req.body.order_id }, message: 'A payment record already exists. This API does not process or charge a payment.' });
    }
    // Ignore a client-supplied amount; the authoritative total is read from the locked order.
    validMoney(orders.total_amount, 'Order total');
    const [inserted] = await connection.execute('INSERT INTO payments (order_id, student_id, payment_method, amount, currency, payment_status) VALUES (?, ?, ?, ?, ?, \'Pending\')', [orderId, orders.student_id, method, orders.total_amount, process.env.PAYMENT_CURRENCY || 'INR']);
    await connection.execute('INSERT INTO payment_attempts (payment_id, attempt_number, payment_status, amount) VALUES (?, 1, \'Pending\', ?)', [inserted.insertId, orders.total_amount]);
    await connection.execute('UPDATE orders SET payment_status = \'Pending\' WHERE order_id = ?', [orderId]);
    const [[payment]] = await connection.execute('SELECT payment_id, payment_method, amount, currency, payment_status, transaction_reference, gateway_order_id, gateway_payment_id, payment_date FROM payments WHERE payment_id = ?', [inserted.insertId]);
    await connection.commit();
    res.status(201).json({ payment: { ...payment, order_id: req.body.order_id }, message: 'Payment details were recorded as pending. No payment was processed.' });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.get('/payments', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute(
    `SELECT p.payment_id, o.order_code AS order_id, p.payment_method, p.transaction_reference, p.amount, p.currency,
      p.payment_status, p.gateway_order_id, p.gateway_payment_id, p.payment_date FROM payments p JOIN orders o ON o.order_id = p.order_id
     WHERE o.student_id = ? ORDER BY p.created_at DESC`, [req.auth.sub],
  );
  res.json({ payments: rows });
}));

router.get('/payments/:id', requireAuth, asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute(
    `SELECT p.payment_id, o.order_code AS order_id, o.student_id, p.payment_method, p.transaction_reference,
      p.amount, p.currency, p.payment_status, p.gateway_order_id, p.gateway_payment_id, p.payment_date, p.created_at, p.updated_at FROM payments p JOIN orders o ON o.order_id = p.order_id
     WHERE p.payment_id = ?`, [req.params.id],
  );
  if (!rows.length) return res.status(404).json({ message: 'Payment not found.' });
  if (req.auth.role !== 'admin' && (req.auth.role !== 'student' || Number(rows[0].student_id) !== Number(req.auth.sub))) return res.status(403).json({ message: 'This payment does not belong to your account.' });
  const { student_id, ...payment } = rows[0];
  res.json({ payment });
}));

router.post('/pickup', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const orderId = await getOrderInternalId(req.body.order_id, connection);
    if (!orderId) { await connection.rollback(); return res.status(404).json({ message: 'Order not found.' }); }
    const [[order]] = await connection.execute('SELECT student_id, order_status, pickup_time, pickup_slot FROM orders WHERE order_id = ? FOR UPDATE', [orderId]);
    if (Number(order.student_id) !== Number(req.auth.sub)) { await connection.rollback(); return res.status(403).json({ message: 'This order does not belong to your account.' }); }
    if (order.order_status !== 'Pending') throw Object.assign(new Error('Pickup details can only be changed before an order is confirmed.'), { status: 409 });
    const pickupTime = req.body.pickup_time ? new Date(req.body.pickup_time) : order.pickup_time ? new Date(order.pickup_time) : null;
    if (!pickupTime || Number.isNaN(pickupTime.getTime())) throw Object.assign(new Error('A valid pickup time is required.'), { status: 400 });
    if (pickupTime.getTime() <= Date.now()) throw Object.assign(new Error('Pickup time must be in the future.'), { status: 400 });
    const pickupSlot = req.body.pickup_slot || order.pickup_slot;
    if (pickupSlot) {
      if (!PICKUP_SLOTS.includes(pickupSlot)) throw Object.assign(new Error('Choose a valid pickup slot.'), { status: 400 });
      const actualSlot = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(pickupTime).toUpperCase();
      if (actualSlot !== pickupSlot) throw Object.assign(new Error('Pickup date/time must match the selected pickup slot.'), { status: 400 });
    }
    const counter = cleanText(req.body.pickup_counter ?? 'Main Canteen', 'Pickup counter', 100);
    const token = `PK-${orderId}`;
    await connection.execute(
      `INSERT INTO pickups (order_id, pickup_time, pickup_status, pickup_token, pickup_counter)
       VALUES (?, ?, 'Scheduled', ?, ?) ON DUPLICATE KEY UPDATE pickup_time = VALUES(pickup_time), pickup_counter = VALUES(pickup_counter)`,
      [orderId, pickupTime, token, counter],
    );
    await connection.execute('UPDATE orders SET pickup_time = ?, pickup_slot = ? WHERE order_id = ?', [pickupTime, pickupSlot || null, orderId]);
    const [[pickup]] = await connection.execute('SELECT pickup_id AS pick_id, order_id, pickup_time, pickup_status, pickup_token, pickup_counter FROM pickups WHERE order_id = ?', [orderId]);
    pickup.order_id = req.body.order_id;
    await connection.commit();
    res.status(201).json({ pickup });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
}));

router.get('/pickup/:id', requireAuth, asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute(
    `SELECT p.pickup_id AS pick_id, o.order_code AS order_id, o.student_id,
      p.pickup_time, p.pickup_status, p.pickup_token, p.pickup_counter
     FROM pickups p JOIN orders o ON o.order_id = p.order_id WHERE p.pickup_id = ?`, [req.params.id],
  );
  if (!rows.length) return res.status(404).json({ message: 'Pickup record not found.' });
  if (req.auth.role !== 'admin' && (req.auth.role !== 'student' || Number(rows[0].student_id) !== Number(req.auth.sub))) return res.status(403).json({ message: 'This pickup record does not belong to your account.' });
  const { student_id, ...pickup } = rows[0];
  res.json({ pickup });
}));

const queueSql = `WITH active_entries AS (
  SELECT q.queue_id, q.queue_date, q.queue_number, q.queue_status, q.created_at AS queue_created_at,
    q.order_id AS order_internal_id, o.order_code AS order_id, o.student_id, o.order_status, o.total_amount, o.pickup_time, o.pickup_slot, o.created_at AS order_date,
    s.student_name,
    ROW_NUMBER() OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '') ORDER BY q.created_at, q.queue_id) AS queue_position,
    COUNT(*) OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '')) AS active_queue_count
  FROM queue_entries q JOIN orders o ON o.order_id = q.order_id
  JOIN students s ON s.student_id = o.student_id
  WHERE q.queue_status IN (${ACTIVE_QUEUE.map(() => '?').join(',')})
)
SELECT q.*, (SELECT JSON_ARRAYAGG(JSON_OBJECT('food_id', oi.food_id, 'food_name', oi.food_name_snapshot, 'quantity', oi.quantity))
  FROM order_items oi WHERE oi.order_id = q.order_internal_id) AS items
FROM active_entries q`;

async function queueForStudent(studentId) {
  const [rows] = await getPool().execute(`${queueSql} WHERE q.student_id = ? ORDER BY q.queue_date, q.queue_position`, [...ACTIVE_QUEUE, studentId]);
  return rows;
}

router.get('/queue/me', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  res.json({ entries: await queueForStudent(req.auth.sub) });
}));

router.get('/queue/order/:orderId', requireAuth, asyncRoute(async (req, res) => {
  const orderId = await getOrderInternalId(req.params.orderId);
  if (!orderId) return res.status(404).json({ message: 'Order not found.' });
  const [orders] = await getPool().execute('SELECT student_id FROM orders WHERE order_id = ?', [orderId]);
  if (req.auth.role !== 'admin' && (req.auth.role !== 'student' || Number(orders[0].student_id) !== Number(req.auth.sub))) return res.status(403).json({ message: 'This order does not belong to your account.' });
  const [entries] = await getPool().execute(`${queueSql} WHERE q.order_internal_id = ?`, [...ACTIVE_QUEUE, orderId]);
  res.json({ entry: entries[0] || null, message: entries.length ? undefined : 'This order has not entered the active queue.' });
}));

export default router;
