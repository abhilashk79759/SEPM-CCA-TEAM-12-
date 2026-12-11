import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
import { getPool } from '../db.js';
import { getOrderBundle } from '../orderRepository.js';
import { asyncRoute } from '../validation.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];
const ACTIVE_QUEUE = ['Waiting', 'Confirmed', 'Accepted', 'Preparing', 'Ready for Pickup'];
const foodSelect = `SELECT f.food_id, f.food_name, f.description, f.price, f.image,
  f.availability AS available, c.category_id, c.category_name AS category, f.created_at
  FROM food_items f JOIN food_categories c ON c.category_id = f.category_id`;

router.get('/admin/me', ...adminOnly, asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute('SELECT admin_id, admin_name, email, created_at FROM admins WHERE admin_id = ?', [req.auth.sub]);
  if (!rows.length) return res.status(404).json({ message: 'Administrator account not found.' });
  res.json({ admin: { ...rows[0], role: 'admin' } });
}));

router.get('/admin/stats', ...adminOnly, asyncRoute(async (_req, res) => {
  const pool = getPool();
  const [[students]] = await pool.query('SELECT COUNT(*) AS total_students FROM students');
  const [[orders]] = await pool.query(`SELECT COUNT(*) AS total_orders,
    SUM(order_status = 'Pending') AS pending_orders, SUM(order_status = 'Completed') AS completed_orders
    FROM orders`);
  const [[food]] = await pool.query(`SELECT COUNT(*) AS total_menu_items,
    SUM(availability = TRUE) AS available_food_items, SUM(availability = FALSE) AS unavailable_food_items
    FROM food_items`);
  const [[queue]] = await pool.query(`SELECT COUNT(*) AS active_queue_entries FROM queue_entries
    WHERE queue_status IN ('Waiting','Confirmed','Accepted','Preparing','Ready for Pickup')`);
  const [payments] = await pool.query(`SELECT payment_status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
    FROM payments GROUP BY payment_status ORDER BY payment_status`);
  res.json({ stats: {
    total_students: Number(students.total_students), total_orders: Number(orders.total_orders),
    pending_orders: Number(orders.pending_orders || 0), completed_orders: Number(orders.completed_orders || 0),
    total_menu_items: Number(food.total_menu_items), available_food_items: Number(food.available_food_items || 0),
    unavailable_food_items: Number(food.unavailable_food_items || 0), active_queue_entries: Number(queue.active_queue_entries),
    payment_summary: payments.map((entry) => ({ payment_status: entry.payment_status, count: Number(entry.count), amount: Number(entry.amount) })),
  } });
}));

router.get('/admin/students', ...adminOnly, asyncRoute(async (_req, res) => {
  const [students] = await getPool().query('SELECT student_id, student_name, email, phone, created_at FROM students ORDER BY student_name LIMIT 1000');
  res.json({ students });
}));

router.get('/admin/orders', ...adminOnly, asyncRoute(async (req, res) => {
  const [rows] = await getPool().query('SELECT order_code FROM orders ORDER BY created_at DESC LIMIT 500');
  const orders = await Promise.all(rows.map(async ({ order_code }) => {
    const bundle = await getOrderBundle(order_code);
    return { ...bundle.order, payment: bundle.payment, pickup: bundle.pickup };
  }));
  const query = String(req.query.search || '').trim().toLowerCase();
  res.json({ orders: query ? orders.filter((order) => String(order.order_id).toLowerCase().includes(query) || String(order.student_name).toLowerCase().includes(query)) : orders });
}));

router.get('/admin/payments', ...adminOnly, asyncRoute(async (_req, res) => {
  const [payments] = await getPool().query(
    `SELECT p.payment_id, o.order_code AS order_id, o.student_id, s.student_name,
      p.payment_method, p.transaction_reference, p.gateway_order_id, p.gateway_payment_id, p.currency, p.amount, p.payment_status, p.payment_date
     FROM payments p JOIN orders o ON o.order_id = p.order_id
     JOIN students s ON s.student_id = o.student_id ORDER BY p.created_at DESC LIMIT 1000`,
  );
  res.json({ payments });
}));

router.get('/admin/queue', ...adminOnly, asyncRoute(async (_req, res) => {
  const [entries] = await getPool().execute(
    `WITH active_entries AS (
      SELECT q.queue_id, q.order_id AS order_internal_id, q.queue_date, q.queue_number, q.queue_status, q.created_at AS queue_created_at,
        o.order_code AS order_id, o.student_id, s.student_name, o.order_status, o.total_amount,
        o.pickup_time, o.pickup_slot, o.created_at AS order_date,
        ROW_NUMBER() OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '') ORDER BY q.created_at, q.queue_id) AS queue_position,
        COUNT(*) OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '')) AS active_queue_count
      FROM queue_entries q JOIN orders o ON o.order_id = q.order_id JOIN students s ON s.student_id = o.student_id
      WHERE q.queue_status IN (${ACTIVE_QUEUE.map(() => '?').join(',')})
    )
    SELECT a.*, (SELECT JSON_ARRAYAGG(JSON_OBJECT('food_id', i.food_id, 'food_name', i.food_name_snapshot, 'quantity', i.quantity))
      FROM order_items i WHERE i.order_id = a.order_internal_id) AS items
    FROM active_entries a ORDER BY a.queue_date, a.queue_position`, ACTIVE_QUEUE,
  );
  res.json({ entries });
}));

router.get('/admin/dashboard', ...adminOnly, asyncRoute(async (_req, res) => {
  const [students] = await getPool().query('SELECT student_id, student_name, email, phone, created_at FROM students ORDER BY student_name LIMIT 1000');
  const [food] = await getPool().query(`${foodSelect} ORDER BY f.food_name LIMIT 1000`);
  const [orderRows] = await getPool().query('SELECT order_code FROM orders ORDER BY created_at DESC LIMIT 500');
  const orders = await Promise.all(orderRows.map(async ({ order_code }) => {
    const bundle = await getOrderBundle(order_code);
    return { ...bundle.order, payment: bundle.payment, pickup: bundle.pickup };
  }));
  const [payments] = await getPool().query(
    `SELECT p.payment_id, o.order_code AS order_id, o.student_id, s.student_name,
      p.payment_method, p.transaction_reference, p.gateway_order_id, p.gateway_payment_id, p.currency, p.amount, p.payment_status, p.payment_date
     FROM payments p JOIN orders o ON o.order_id = p.order_id
     JOIN students s ON s.student_id = o.student_id ORDER BY p.created_at DESC LIMIT 1000`,
  );
  const [queue] = await getPool().execute(
    `WITH active_entries AS (
      SELECT q.queue_id, q.order_id AS order_internal_id, q.queue_date, q.queue_number, q.queue_status,
        o.order_code AS order_id, o.student_id, s.student_name, o.order_status, o.total_amount,
        o.pickup_time, o.pickup_slot, o.created_at AS order_date,
        ROW_NUMBER() OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '') ORDER BY q.created_at, q.queue_id) AS queue_position,
        COUNT(*) OVER (PARTITION BY q.queue_date, COALESCE(o.pickup_slot, '')) AS active_queue_count
      FROM queue_entries q JOIN orders o ON o.order_id = q.order_id JOIN students s ON s.student_id = o.student_id
      WHERE q.queue_status IN (${ACTIVE_QUEUE.map(() => '?').join(',')})
    )
    SELECT a.*,
      (SELECT JSON_ARRAYAGG(JSON_OBJECT('food_id', i.food_id, 'food_name', i.food_name_snapshot, 'quantity', i.quantity))
       FROM order_items i WHERE i.order_id = a.order_internal_id) AS items
    FROM active_entries a ORDER BY a.queue_date, a.queue_position`, ACTIVE_QUEUE,
  );
  const [notifications] = await getPool().query(
    `SELECT n.notification_id, n.student_id, s.student_name, o.order_code AS order_id,
      n.title, n.message, n.notification_type, n.is_read, n.created_at
     FROM notifications n JOIN students s ON s.student_id = n.student_id
     LEFT JOIN orders o ON o.order_id = n.order_id
     ORDER BY n.created_at DESC, n.notification_id DESC LIMIT 100`,
  );
  res.json({ records: { students, food, orders, payments, queue, notifications } });
}));

export default router;
