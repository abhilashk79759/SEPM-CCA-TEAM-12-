import { Router } from 'express';
import { ORDER_STAGES, PICKUP_STATUS_BY_STAGE } from '../workflow.js';
import { authUser, requireAuth, requireRole } from '../auth.js';
import { getPool } from '../db.js';
import { getOrderBundle, getOrderInternalId } from '../orderRepository.js';
import { notifyOrderPlaced, notifyOrderStatus, notifyQueueAssigned } from '../notifications.js';
import { asyncRoute, cleanText, validPositiveInteger } from '../validation.js';

const router = Router();
const PICKUP_SLOTS = ['11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM', '2:00 PM'];

function parsePickup(body) {
  if (!body.pickup_time) return { time: null, slot: null };
  const time = new Date(body.pickup_time);
  if (Number.isNaN(time.getTime()) || time.getTime() <= Date.now()) throw Object.assign(new Error('Pickup time must be a valid future date and time.'), { status: 400 });
  const slot = body.pickup_slot ? cleanText(body.pickup_slot, 'Pickup time', 20) : null;
  if (slot && !PICKUP_SLOTS.includes(slot)) throw Object.assign(new Error('Choose a valid pickup slot.'), { status: 400 });
  if (slot) {
    const actualSlot = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(time).toUpperCase();
    if (actualSlot !== slot) throw Object.assign(new Error('Pickup date/time must match the selected pickup slot.'), { status: 400 });
  }
  return { time, slot };
}

router.post('/orders', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const user = authUser(req);
  const source = req.body.items;
  if (!Array.isArray(source) || source.length < 1 || source.length > 30) throw Object.assign(new Error('Add between 1 and 30 food items.'), { status: 400 });
  const itemMap = new Map();
  for (const item of source) {
    const foodId = Number(item.food_id);
    if (!Number.isSafeInteger(foodId) || foodId < 1) throw Object.assign(new Error('A food item id is invalid.'), { status: 400 });
    const quantity = validPositiveInteger(item.quantity, 'Quantity', 10);
    itemMap.set(foodId, (itemMap.get(foodId) || 0) + quantity);
    if (itemMap.get(foodId) > 10) throw Object.assign(new Error('Each food quantity is limited to 10.'), { status: 400 });
  }
  const { time: pickupTime, slot } = parsePickup(req.body);
  const special = cleanText(req.body.special_instructions ?? '', 'Special instructions', 300, { required: false });
  const connection = await getPool().getConnection();
  let orderCode;
  try {
    await connection.beginTransaction();
    const ids = [...itemMap.keys()].sort((a, b) => a - b);
    const placeholders = ids.map(() => '?').join(',');
    const [foods] = await connection.execute(`SELECT food_id, food_name, price, availability FROM food_items WHERE food_id IN (${placeholders}) ORDER BY food_id FOR UPDATE`, ids);
    if (foods.length !== ids.length) throw Object.assign(new Error('One or more selected food items are no longer available.'), { status: 409 });
    const byId = new Map(foods.map((food) => [Number(food.food_id), food]));
    let totalPaise = 0;
    const lines = ids.map((id) => {
      const food = byId.get(id);
      if (!food.availability) throw Object.assign(new Error(`${food.food_name} is currently unavailable.`), { status: 409 });
      const quantity = itemMap.get(id);
      const unitPaise = Math.round(Number(food.price) * 100);
      const subtotalPaise = unitPaise * quantity;
      totalPaise += subtotalPaise;
      return { food_id: id, food_name: food.food_name, quantity, unit: unitPaise / 100, subtotal: subtotalPaise / 100 };
    });
    const [inserted] = await connection.execute(
      `INSERT INTO orders (student_id, total_amount, order_status, payment_status, pickup_time, pickup_slot, special_instructions)
       VALUES (?, ?, 'Pending', 'Pending', ?, ?, ?)`,
      [user.id, totalPaise / 100, pickupTime, slot, special],
    );
    orderCode = `SC-${inserted.insertId}`;
    await connection.execute('UPDATE orders SET order_code = ? WHERE order_id = ?', [orderCode, inserted.insertId]);
    for (const line of lines) {
      await connection.execute(
        'INSERT INTO order_items (order_id, food_id, food_name_snapshot, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [inserted.insertId, line.food_id, line.food_name, line.quantity, line.unit, line.subtotal],
      );
    }
    await connection.execute('INSERT INTO order_status_history (order_id, order_status) VALUES (?, ?)', [inserted.insertId, 'Pending']);
    await notifyOrderPlaced(connection, user.id, inserted.insertId, orderCode);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  const bundle = await getOrderBundle(orderCode);
  res.status(201).json({ order: bundle.order, payment: bundle.payment, pickup: bundle.pickup, warnings: [] });
}));

router.get('/orders', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute('SELECT order_code FROM orders WHERE student_id = ? ORDER BY created_at DESC LIMIT 200', [req.auth.sub]);
  const orders = await Promise.all(rows.map(async ({ order_code }) => {
    const bundle = await getOrderBundle(order_code);
    return { ...bundle.order, payment: bundle.payment, pickup: bundle.pickup };
  }));
  res.json({ orders });
}));

router.get('/orders/:id', requireAuth, asyncRoute(async (req, res) => {
  const bundle = await getOrderBundle(req.params.id);
  if (!bundle) return res.status(404).json({ message: 'Order not found.' });
  if (req.auth.role !== 'admin' && (req.auth.role !== 'student' || Number(bundle.order.student_id) !== Number(req.auth.sub))) {
    return res.status(403).json({ message: 'This order does not belong to your account.' });
  }
  res.json(bundle);
}));

router.delete('/orders/:id', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const orderId = await getOrderInternalId(req.params.id, connection);
    if (!orderId) { await connection.rollback(); return res.status(404).json({ message: 'Order not found.' }); }
    const [[order]] = await connection.execute('SELECT student_id, order_status, order_code FROM orders WHERE order_id = ? FOR UPDATE', [orderId]);
    if (Number(order.student_id) !== Number(req.auth.sub)) { await connection.rollback(); return res.status(403).json({ message: 'This order does not belong to your account.' }); }
    if (order.order_status !== 'Pending') throw Object.assign(new Error('Only pending orders can be cancelled. Contact the canteen for help with a confirmed order.'), { status: 409 });
    await connection.execute("UPDATE orders SET order_status = 'Cancelled', payment_status = IF(payment_status = 'Pending', 'Cancelled', payment_status) WHERE order_id = ?", [orderId]);
    await connection.execute("UPDATE payments SET payment_status = IF(payment_status = 'Pending', 'Cancelled', payment_status) WHERE order_id = ?", [orderId]);
    await connection.execute("UPDATE pickups SET pickup_status = 'Cancelled' WHERE order_id = ?", [orderId]);
    await connection.execute("UPDATE queue_entries SET queue_status = 'Cancelled' WHERE order_id = ?", [orderId]);
    await connection.execute('INSERT INTO order_status_history (order_id, order_status) VALUES (?, \'Cancelled\')', [orderId]);
    await notifyOrderStatus(connection, order.student_id, orderId, order.order_code, 'Cancelled');
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  res.json(await getOrderBundle(req.params.id));
}));

router.put('/orders/:id/status', requireAuth, requireRole('admin'), asyncRoute(async (req, res) => {
  const status = cleanText(req.body.order_status ?? req.body.status, 'Order status', 30);
  if (!ORDER_STAGES.includes(status)) throw Object.assign(new Error('That order status is not supported.'), { status: 400 });
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const orderInternalId = await getOrderInternalId(req.params.id, connection);
    if (!orderInternalId) { await connection.rollback(); return res.status(404).json({ message: 'Order not found.' }); }
    const [[rows]] = await connection.execute('SELECT student_id, order_code, order_status, payment_status, pickup_time, pickup_slot FROM orders WHERE order_id = ? FOR UPDATE', [orderInternalId]);
    const index = ORDER_STAGES.indexOf(rows.order_status);
    const next = index < 0 ? null : ORDER_STAGES[index + 1];
    if (!next || next !== status) throw Object.assign(new Error(next ? `Order must move to ${next} next.` : 'This order cannot move to another status.'), { status: 409 });
    if (status === 'Confirmed' && !rows.pickup_time) throw Object.assign(new Error('Set a scheduled pickup time before confirming this order.'), { status: 409 });
    const eligiblePayments = process.env.NODE_ENV === 'production' ? ['Successful', 'Cash on Pickup'] : ['Successful', 'Cash on Pickup', 'Simulated'];
    if (status === 'Confirmed' && !eligiblePayments.includes(rows.payment_status)) throw Object.assign(new Error('Confirm payment or choose Cash on Pickup before confirming this order.'), { status: 409 });
    await connection.execute('UPDATE orders SET order_status = ? WHERE order_id = ?', [status, orderInternalId]);
    await connection.execute('INSERT INTO order_status_history (order_id, order_status, changed_by_admin_id) VALUES (?, ?, ?)', [orderInternalId, status, req.auth.sub]);
    await notifyOrderStatus(connection, rows.student_id, orderInternalId, rows.order_code, status);
    if (PICKUP_STATUS_BY_STAGE[status]) await connection.execute('UPDATE pickups SET pickup_status = ? WHERE order_id = ?', [PICKUP_STATUS_BY_STAGE[status], orderInternalId]);
    const [queueRows] = await connection.execute('SELECT queue_id FROM queue_entries WHERE order_id = ? FOR UPDATE', [orderInternalId]);
    if (status === 'Confirmed' && !queueRows.length) {
      const queueDate = new Date(rows.pickup_time).toISOString().slice(0, 10);
      await connection.execute('INSERT IGNORE INTO queue_sequences (queue_date, last_number) VALUES (?, 0)', [queueDate]);
      const [[sequence]] = await connection.execute('SELECT last_number FROM queue_sequences WHERE queue_date = ? FOR UPDATE', [queueDate]);
      const number = Number(sequence.last_number) + 1;
      await connection.execute('UPDATE queue_sequences SET last_number = ? WHERE queue_date = ?', [number, queueDate]);
      const queueNumber = `Q-${queueDate.replaceAll('-', '')}-${String(number).padStart(3, '0')}`;
      await connection.execute('INSERT INTO queue_entries (order_id, queue_date, queue_number, queue_status) VALUES (?, ?, ?, ?)', [orderInternalId, queueDate, queueNumber, 'Confirmed']);
      await notifyQueueAssigned(connection, rows.student_id, orderInternalId, rows.order_code, queueNumber);
    } else if (queueRows.length) {
      const queueStatus = status === 'Pending' ? 'Waiting' : status;
      await connection.execute('UPDATE queue_entries SET queue_status = ? WHERE order_id = ?', [queueStatus, orderInternalId]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
  res.json(await getOrderBundle(req.params.id));
}));

export default router;
