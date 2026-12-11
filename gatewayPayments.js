import { Router } from 'express';
import { requireAuth, requireRole } from '../auth.js';
import { getPool } from '../db.js';
import { createRazorpayOrder, fetchRazorpayPayment, paymentMode, verifyCheckoutSignature, verifyWebhookSignature } from '../gateway.js';
import { getOrderBundle, getOrderInternalId } from '../orderRepository.js';
import { notifyOrderPlaced, notifyPayment } from '../notifications.js';
import { asyncRoute, cleanText, validPositiveInteger } from '../validation.js';

const router = Router();
const PAYMENT_METHODS = ['UPI', 'Debit Card', 'Credit Card', 'Net Banking', 'Cash on Pickup'];
const ONLINE_METHODS = PAYMENT_METHODS.filter((method) => method !== 'Cash on Pickup');
const PICKUP_SLOTS = ['11:30 AM', '12:00 PM', '12:30 PM', '1:00 PM', '1:30 PM', '2:00 PM'];

function futurePickup(body) {
  const time = new Date(body.pickup_time);
  const slot = cleanText(body.pickup_slot, 'Pickup time', 20);
  if (Number.isNaN(time.getTime()) || time.getTime() <= Date.now() || !PICKUP_SLOTS.includes(slot)) throw Object.assign(new Error('Choose a valid future pickup date and time slot.'), { status: 400 });
  const actualSlot = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }).format(time).toUpperCase();
  if (actualSlot !== slot) throw Object.assign(new Error('Pickup date/time must match the selected pickup slot.'), { status: 400 });
  return { time, slot };
}

function checkoutKey(req) {
  const value = String(req.get('Idempotency-Key') || '');
  if (!/^[a-zA-Z0-9_-]{16,64}$/.test(value)) throw Object.assign(new Error('A valid Idempotency-Key header is required.'), { status: 400 });
  return value;
}

async function providerOrder(payment, orderCode) {
  const providerOrder = await createRazorpayOrder({
    amount: Math.round(Number(payment.amount) * 100),
    currency: payment.currency,
    receipt: orderCode,
    notes: { canteen_order_id: orderCode, student_id: String(payment.student_id) },
  });
  return providerOrder;
}

async function paymentLaunch(payment, orderCode, mode) {
  if (mode === 'razorpay' && !payment.gateway_order_id) {
    const providerOrder = await providerOrder(payment, orderCode);
    const pool = getPool();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [[current]] = await connection.execute('SELECT payment_status, gateway_order_id FROM payments WHERE payment_id = ? FOR UPDATE', [payment.payment_id]);
      if (current.payment_status !== 'Pending') throw Object.assign(new Error('This payment is no longer eligible for checkout.'), { status: 409 });
      if (current.gateway_order_id && current.gateway_order_id !== providerOrder.id) throw Object.assign(new Error('A payment checkout is already active for this order.'), { status: 409 });
      await connection.execute('UPDATE payments SET gateway_order_id = ? WHERE payment_id = ?', [providerOrder.id, payment.payment_id]);
      const [[attempt]] = await connection.execute('SELECT attempt_id FROM payment_attempts WHERE payment_id = ? ORDER BY attempt_number DESC LIMIT 1 FOR UPDATE', [payment.payment_id]);
      if (attempt) await connection.execute('UPDATE payment_attempts SET gateway_order_id = ? WHERE attempt_id = ?', [providerOrder.id, attempt.attempt_id]);
      await connection.commit();
      payment.gateway_order_id = providerOrder.id;
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  }
  return {
    mode,
    payment_id: payment.payment_id,
    key_id: mode === 'razorpay' ? process.env.RAZORPAY_KEY_ID : null,
    gateway_order: mode === 'razorpay' ? {
      id: payment.gateway_order_id,
      amount: Math.round(Number(payment.amount) * 100),
      currency: payment.currency,
    } : null,
  };
}

router.post('/payments/create-order', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const configuredMode = paymentMode();
  const key = checkoutKey(req);
  const method = cleanText(req.body.payment_method, 'Payment method', 40);
  if (!PAYMENT_METHODS.includes(method)) throw Object.assign(new Error('Choose a supported payment method.'), { status: 400 });
  let mode = method === 'Cash on Pickup' ? 'cash' : configuredMode;
  if (mode === 'demo' && process.env.NODE_ENV === 'production' && method !== 'Cash on Pickup') throw Object.assign(new Error('Online demo payments are disabled in production. Configure a payment gateway.'), { status: 503 });
  const { time, slot } = futurePickup(req.body);
  const items = req.body.items;
  if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw Object.assign(new Error('Add between 1 and 30 food items.'), { status: 400 });
  const quantities = new Map();
  for (const item of items) {
    const foodId = validPositiveInteger(item.food_id, 'Food item id', Number.MAX_SAFE_INTEGER);
    const quantity = validPositiveInteger(item.quantity, 'Quantity', 10);
    quantities.set(foodId, (quantities.get(foodId) || 0) + quantity);
    if (quantities.get(foodId) > 10) throw Object.assign(new Error('Each food quantity is limited to 10.'), { status: 400 });
  }
  const special = cleanText(req.body.special_instructions || '', 'Special instructions', 300, { required: false });
  const connection = await getPool().getConnection();
  let payment;
  let orderCode;
  try {
    await connection.beginTransaction();
    const [existing] = await connection.execute(
      `SELECT o.order_id, o.order_code, o.student_id, p.payment_id, p.payment_method, p.amount,
        p.currency, p.payment_status, p.gateway_order_id, p.gateway_payment_id
       FROM orders o JOIN payments p ON p.order_id = o.order_id WHERE o.checkout_key = ? FOR UPDATE`, [key],
    );
    if (existing.length) {
      if (Number(existing[0].student_id) !== Number(req.auth.sub)) throw Object.assign(new Error('This checkout key belongs to another account.'), { status: 409 });
      payment = existing[0];
      mode = payment.payment_method === 'Cash on Pickup' ? 'cash' : configuredMode;
      orderCode = payment.order_code;
      await connection.commit();
    } else {
      const foodIds = [...quantities.keys()].sort((a, b) => a - b);
      const [foods] = await connection.execute(
        `SELECT food_id, food_name, price, availability FROM food_items WHERE food_id IN (${foodIds.map(() => '?').join(',')}) ORDER BY food_id FOR UPDATE`, foodIds,
      );
      if (foods.length !== foodIds.length || foods.some((food) => !food.availability)) throw Object.assign(new Error('One or more selected food items are unavailable.'), { status: 409 });
      const foodMap = new Map(foods.map((food) => [Number(food.food_id), food]));
      const lines = foodIds.map((id) => {
        const food = foodMap.get(id);
        const quantity = quantities.get(id);
        const cents = Math.round(Number(food.price) * 100) * quantity;
        return { food_id: id, food_name: food.food_name, quantity, unit_price: Number(food.price), subtotal: cents / 100 };
      });
      const amount = Number(lines.reduce((sum, line) => sum + Math.round(line.subtotal * 100), 0) / 100);
      const currency = process.env.PAYMENT_CURRENCY || 'INR';
      if (currency !== 'INR') throw Object.assign(new Error('This canteen checkout currently supports INR only.'), { status: 500 });
      if (mode === 'razorpay' && amount < 1) throw Object.assign(new Error('Razorpay requires an order total of at least ₹1.'), { status: 400 });
      const status = method === 'Cash on Pickup' ? 'Cash on Pickup' : 'Pending';
      const [created] = await connection.execute(
        `INSERT INTO orders (student_id, total_amount, checkout_key, order_status, payment_status, pickup_time, pickup_slot, special_instructions)
         VALUES (?, ?, ?, 'Pending', ?, ?, ?, ?)`,
        [req.auth.sub, amount, key, status, time, slot, special],
      );
      orderCode = `SC-${created.insertId}`;
      await connection.execute('UPDATE orders SET order_code = ? WHERE order_id = ?', [orderCode, created.insertId]);
      for (const line of lines) await connection.execute(
        'INSERT INTO order_items (order_id, food_id, food_name_snapshot, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [created.insertId, line.food_id, line.food_name, line.quantity, line.unit_price, line.subtotal],
      );
      await connection.execute('INSERT INTO order_status_history (order_id, order_status) VALUES (?, \'Pending\')', [created.insertId]);
      await notifyOrderPlaced(connection, req.auth.sub, created.insertId, orderCode);
      const [paymentResult] = await connection.execute(
        `INSERT INTO payments (order_id, student_id, payment_method, amount, currency, payment_status)
         VALUES (?, ?, ?, ?, ?, ?)`, [created.insertId, req.auth.sub, method, amount, currency, status],
      );
      const [attempts] = await connection.execute(
        'INSERT INTO payment_attempts (payment_id, attempt_number, payment_status, amount) VALUES (?, 1, \'Pending\', ?)',
        [paymentResult.insertId, amount],
      );
      await connection.execute(
        `INSERT INTO pickups (order_id, pickup_time, pickup_status, pickup_token, pickup_counter)
         VALUES (?, ?, 'Scheduled', ?, 'Main Canteen')`, [created.insertId, time, `PK-${created.insertId}`],
      );
      const [[newPayment]] = await connection.execute(
        'SELECT payment_id, order_id, student_id, payment_method, amount, currency, payment_status, gateway_order_id, gateway_payment_id FROM payments WHERE payment_id = ?', [paymentResult.insertId],
      );
      payment = { ...newPayment, order_code: orderCode, attempt_id: attempts.insertId };
      await connection.commit();
    }
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }

  if (payment.payment_status === 'Failed') throw Object.assign(new Error('This payment failed. Use the retry endpoint to try again.'), { status: 409 });
  const launch = payment.payment_status === 'Cash on Pickup'
    ? { mode: 'cash', payment_id: payment.payment_id, key_id: null, gateway_order: null }
    : await paymentLaunch(payment, orderCode, mode);
  const bundle = await getOrderBundle(orderCode);
  res.status(200).json({ ...launch, order: bundle.order, payment: bundle.payment, pickup: bundle.pickup,
    message: mode === 'demo' ? 'DEMO PAYMENT: no money will be charged. Choose a simulation result to test the flow.' : undefined });
}));

router.post('/payments/verify', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const paymentId = validPositiveInteger(req.body.payment_id, 'Payment id', Number.MAX_SAFE_INTEGER);
  const [rows] = await getPool().execute(
    `SELECT p.*, o.order_code,
      (SELECT attempt_id FROM payment_attempts a WHERE a.payment_id = p.payment_id ORDER BY attempt_number DESC LIMIT 1) AS current_attempt_id
     FROM payments p JOIN orders o ON o.order_id = p.order_id
     WHERE p.payment_id = ? AND p.student_id = ?`, [paymentId, req.auth.sub],
  );
  if (!rows.length) return res.status(404).json({ message: 'Payment not found.' });
  const payment = rows[0];
  if (payment.payment_status === 'Successful' || payment.payment_status === 'Simulated') {
    return res.json({ order: (await getOrderBundle(payment.order_code)).order, payment, message: 'This payment has already been recorded.' });
  }
  if (payment.payment_status !== 'Pending') throw Object.assign(new Error('This payment is no longer pending. Retry the failed attempt or view its current status.'), { status: 409 });
  const mode = paymentMode();
  if (mode === 'demo') {
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ message: 'Demo payment simulation is disabled in production.' });
    const result = req.body.demo_result;
    if (!['success', 'failure'].includes(result)) throw Object.assign(new Error('Choose a valid demo result.'), { status: 400 });
    const status = result === 'success' ? 'Simulated' : 'Failed';
    const connection = await getPool().getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute('UPDATE payments SET payment_status = ?, payment_date = IF(? = \'Simulated\', CURRENT_TIMESTAMP, payment_date) WHERE payment_id = ? AND payment_status = \'Pending\'', [status, status, paymentId]);
      await connection.execute('UPDATE orders SET payment_status = ? WHERE order_id = ? AND payment_status = \'Pending\'', [status, payment.order_id]);
      await connection.execute('UPDATE payment_attempts SET payment_status = ? WHERE payment_id = ? AND payment_status = \'Pending\'', [result === 'success' ? 'Successful' : 'Failed', paymentId]);
      await notifyPayment(connection, { studentId: payment.student_id, orderId: payment.order_id, orderCode: payment.order_code, attemptKey: `attempt:${payment.current_attempt_id}`, result: status });
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  } else {
    const gatewayOrderId = cleanText(req.body.razorpay_order_id, 'Razorpay order id', 80);
    const gatewayPaymentId = cleanText(req.body.razorpay_payment_id, 'Razorpay payment id', 80);
    const signature = String(req.body.razorpay_signature || '');
    if (gatewayOrderId !== payment.gateway_order_id) throw Object.assign(new Error('Payment order does not match this checkout.'), { status: 400 });
    const providerPayment = await fetchRazorpayPayment(gatewayPaymentId);
    if (providerPayment.order_id !== payment.gateway_order_id || Number(providerPayment.amount) !== Math.round(Number(payment.amount) * 100) || providerPayment.currency !== payment.currency) throw Object.assign(new Error('The payment provider amount or order does not match this canteen order.'), { status: 409 });
    if (providerPayment.status === 'failed') {
      const connection = await getPool().getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute("UPDATE payments SET payment_status = 'Failed', gateway_payment_id = ?, transaction_reference = ? WHERE payment_id = ? AND payment_status = 'Pending' AND gateway_order_id = ?", [providerPayment.id, providerPayment.id, paymentId, gatewayOrderId]);
        await connection.execute("UPDATE orders SET payment_status = 'Failed' WHERE order_id = ? AND payment_status = 'Pending'", [payment.order_id]);
        await connection.execute("UPDATE payment_attempts SET payment_status = 'Failed', gateway_payment_id = ? WHERE payment_id = ? AND gateway_order_id = ? AND payment_status = 'Pending'", [providerPayment.id, paymentId, gatewayOrderId]);
        await notifyPayment(connection, { studentId: payment.student_id, orderId: payment.order_id, orderCode: payment.order_code, attemptKey: gatewayOrderId, result: 'Failed' });
        await connection.commit();
      } catch (error) { await connection.rollback(); throw error; }
      finally { connection.release(); }
      const [failed] = await getPool().execute('SELECT payment_id, order_id, payment_method, transaction_reference, amount, currency, payment_status, gateway_order_id, gateway_payment_id FROM payments WHERE payment_id = ?', [paymentId]);
      return res.json({ payment: { ...failed[0], order_id: payment.order_code }, payment_status: 'Failed', message: 'Provider confirmed failure. This order is not marked paid.' });
    }
    if (!verifyCheckoutSignature(gatewayOrderId, gatewayPaymentId, signature)) throw Object.assign(new Error('Payment signature could not be verified.'), { status: 400 });
    if (providerPayment.status !== 'captured') {
      return res.status(202).json({ payment_status: 'Pending', message: 'Payment is not captured yet. The order is not marked paid.' });
    }
    const connection = await getPool().getConnection();
    try {
      await connection.beginTransaction();
      const [[locked]] = await connection.execute('SELECT payment_status, gateway_order_id FROM payments WHERE payment_id = ? FOR UPDATE', [paymentId]);
      if (locked.payment_status === 'Successful') { await connection.commit(); return res.json({ order: (await getOrderBundle(payment.order_code)).order, payment, message: 'Payment was already verified.' }); }
      if (locked.gateway_order_id !== gatewayOrderId || locked.payment_status !== 'Pending') throw Object.assign(new Error('This payment attempt is no longer active.'), { status: 409 });
      await connection.execute("UPDATE payments SET payment_status = 'Successful', gateway_payment_id = ?, transaction_reference = ?, payment_date = CURRENT_TIMESTAMP WHERE payment_id = ?", [providerPayment.id, providerPayment.id, paymentId]);
      await connection.execute("UPDATE orders SET payment_status = 'Successful' WHERE order_id = ?", [payment.order_id]);
      await connection.execute("UPDATE payment_attempts SET payment_status = 'Successful', gateway_payment_id = ? WHERE payment_id = ? AND gateway_order_id = ?", [providerPayment.id, paymentId, gatewayOrderId]);
      await notifyPayment(connection, { studentId: payment.student_id, orderId: payment.order_id, orderCode: payment.order_code, attemptKey: gatewayOrderId, result: 'Successful' });
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
  }
  const bundle = await getOrderBundle(payment.order_code);
  const [updated] = await getPool().execute('SELECT payment_id, order_id, payment_method, transaction_reference, amount, currency, payment_status, gateway_order_id, gateway_payment_id, payment_date FROM payments WHERE payment_id = ?', [paymentId]);
  res.json({ order: bundle.order, payment: { ...updated[0], order_id: payment.order_code }, message: mode === 'demo' ? 'DEMO ONLY: no money was transferred.' : 'Payment was verified by the payment provider.' });
}));

router.post('/payments/:paymentId/retry', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const paymentId = validPositiveInteger(req.params.paymentId, 'Payment id', Number.MAX_SAFE_INTEGER);
  const mode = paymentMode();
  const connection = await getPool().getConnection();
  let payment;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT p.*, o.order_code, o.order_status AS canteen_status FROM payments p JOIN orders o ON o.order_id = p.order_id
       WHERE p.payment_id = ? AND p.student_id = ? FOR UPDATE`, [paymentId, req.auth.sub],
    );
    if (!rows.length) { await connection.rollback(); return res.status(404).json({ message: 'Payment not found.' }); }
    payment = rows[0];
    if (payment.payment_status !== 'Failed' || payment.canteen_status !== 'Pending' || payment.payment_method === 'Cash on Pickup') throw Object.assign(new Error('Only failed payments for pending online orders can be retried.'), { status: 409 });
    const method = req.body.payment_method ? cleanText(req.body.payment_method, 'Payment method', 40) : payment.payment_method;
    if (!ONLINE_METHODS.includes(method)) throw Object.assign(new Error('Choose an online payment method to retry.'), { status: 400 });
    const [[attemptCount]] = await connection.execute('SELECT COUNT(*) AS count FROM payment_attempts WHERE payment_id = ?', [paymentId]);
    if (Number(attemptCount.count) >= 5) throw Object.assign(new Error('This payment has reached the retry limit. Contact the canteen for help.'), { status: 429 });
    const number = Number(attemptCount.count) + 1;
    await connection.execute("UPDATE payments SET payment_method = ?, payment_status = 'Pending', gateway_order_id = NULL, gateway_payment_id = NULL, transaction_reference = NULL, payment_date = NULL WHERE payment_id = ?", [method, paymentId]);
    await connection.execute('UPDATE orders SET payment_status = \'Pending\' WHERE order_id = ?', [payment.order_id]);
    const [attempt] = await connection.execute('INSERT INTO payment_attempts (payment_id, attempt_number, payment_status, amount) VALUES (?, ?, \'Pending\', ?)', [paymentId, number, payment.amount]);
    payment = { ...payment, payment_method: method, payment_status: 'Pending', gateway_order_id: null, gateway_payment_id: null, attempt_id: attempt.insertId };
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  const launch = await paymentLaunch(payment, payment.order_code, mode);
  res.json({ ...launch, payment: { payment_id: payment.payment_id, order_id: payment.order_code, amount: payment.amount, payment_method: payment.payment_method, payment_status: 'Pending' },
    message: mode === 'demo' ? 'DEMO PAYMENT: retry is simulated and will not transfer money.' : undefined });
}));

router.post('/payments/webhook', asyncRoute(async (req, res) => {
  if (!verifyWebhookSignature(req.body, req.get('x-razorpay-signature'))) return res.status(400).json({ message: 'Webhook signature is invalid.' });
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); }
  catch { return res.status(400).json({ message: 'Webhook body is invalid JSON.' }); }
  if (!['payment.captured', 'payment.failed'].includes(event.event)) return res.status(200).json({ received: true, ignored: true });
  const providerPayment = event.payload?.payment?.entity;
  if (!providerPayment?.order_id || !providerPayment?.id) return res.status(400).json({ message: 'Webhook payment data is incomplete.' });
  const [attempts] = await getPool().execute(
    `SELECT a.attempt_id, a.payment_id, a.gateway_order_id, a.payment_status AS attempt_status, a.amount,
      p.order_id, p.student_id, p.currency, p.gateway_order_id AS current_gateway_order_id, o.order_code
     FROM payment_attempts a JOIN payments p ON p.payment_id = a.payment_id
     JOIN orders o ON o.order_id = p.order_id WHERE a.gateway_order_id = ?`, [providerPayment.order_id],
  );
  if (!attempts.length) return res.status(200).json({ received: true, ignored: true });
  const attempt = attempts[0];
  if (Number(providerPayment.amount) !== Math.round(Number(attempt.amount) * 100) || providerPayment.currency !== attempt.currency) return res.status(400).json({ message: 'Webhook amount or currency does not match the payment attempt.' });
  const success = event.event === 'payment.captured' && providerPayment.status === 'captured';
  const status = success ? 'Successful' : 'Failed';
  const eventId = req.get('x-razorpay-event-id');
  if (eventId && (eventId.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(eventId))) return res.status(400).json({ message: 'Webhook event id is invalid.' });
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    if (eventId) {
      const [inserted] = await connection.execute('INSERT IGNORE INTO payment_webhook_events (event_id, event_type, payment_id) VALUES (?, ?, ?)', [eventId, event.event, attempt.payment_id]);
      if (!inserted.affectedRows) { await connection.commit(); return res.status(200).json({ received: true, duplicate: true }); }
    }
    const attemptUpdate = success
      ? "UPDATE payment_attempts SET payment_status = ?, gateway_payment_id = ? WHERE gateway_order_id = ? AND payment_status IN ('Pending','Failed')"
      : "UPDATE payment_attempts SET payment_status = ?, gateway_payment_id = ? WHERE gateway_order_id = ? AND payment_status = 'Pending'";
    await connection.execute(attemptUpdate, [status, providerPayment.id, attempt.gateway_order_id]);
    if (success) {
      await connection.execute(
        `UPDATE payments SET payment_status = 'Successful', gateway_order_id = ?, gateway_payment_id = ?, transaction_reference = ?, payment_date = CURRENT_TIMESTAMP
         WHERE payment_id = ? AND payment_status IN ('Pending','Failed')`,
        [attempt.gateway_order_id, providerPayment.id, providerPayment.id, attempt.payment_id],
      );
      await connection.execute("UPDATE orders SET payment_status = 'Successful' WHERE order_id = ? AND payment_status IN ('Pending','Failed')", [attempt.order_id]);
      await notifyPayment(connection, { studentId: attempt.student_id, orderId: attempt.order_id, orderCode: attempt.order_code, attemptKey: attempt.gateway_order_id, result: 'Successful' });
    } else if (attempt.current_gateway_order_id === attempt.gateway_order_id) {
      await connection.execute("UPDATE payments SET payment_status = 'Failed', gateway_payment_id = ?, transaction_reference = ? WHERE payment_id = ? AND payment_status = 'Pending'", [providerPayment.id, providerPayment.id, attempt.payment_id]);
      await connection.execute("UPDATE orders SET payment_status = 'Failed' WHERE order_id = ? AND payment_status = 'Pending'", [attempt.order_id]);
      await notifyPayment(connection, { studentId: attempt.student_id, orderId: attempt.order_id, orderCode: attempt.order_code, attemptKey: attempt.gateway_order_id, result: 'Failed' });
    }
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  res.status(200).json({ received: true });
}));

router.get('/orders/:orderId/payment', requireAuth, asyncRoute(async (req, res) => {
  const orderId = await getOrderInternalId(req.params.orderId);
  if (!orderId) return res.status(404).json({ message: 'Order not found.' });
  const [rows] = await getPool().execute(
    `SELECT p.payment_id, o.order_code AS order_id, p.student_id, p.payment_method, p.transaction_reference,
      p.amount, p.currency, p.payment_status, p.gateway_order_id, p.gateway_payment_id, p.payment_date, p.created_at, p.updated_at
     FROM payments p JOIN orders o ON o.order_id = p.order_id WHERE p.order_id = ?`, [orderId],
  );
  if (!rows.length) return res.status(404).json({ message: 'Payment not found.' });
  if (req.auth.role !== 'admin' && (req.auth.role !== 'student' || Number(rows[0].student_id) !== Number(req.auth.sub))) return res.status(403).json({ message: 'This payment does not belong to your account.' });
  const { student_id, ...payment } = rows[0];
  res.json({ payment });
}));

export default router;
