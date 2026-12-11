import { Router } from 'express';
import { getPool } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { asyncRoute, validPositiveInteger } from '../validation.js';

const router = Router();

async function getOrCreateCart(studentId, connection = getPool()) {
  await connection.execute('INSERT INTO student_carts (student_id) VALUES (?) ON DUPLICATE KEY UPDATE student_id = VALUES(student_id)', [studentId]);
  const [rows] = await connection.execute('SELECT cart_id FROM student_carts WHERE student_id = ?', [studentId]);
  return rows[0].cart_id;
}

async function readCart(studentId) {
  const pool = getPool();
  const cartId = await getOrCreateCart(studentId, pool);
  const [items] = await pool.execute(
    `SELECT i.food_id, f.food_name, f.description, f.image, f.price, f.availability AS available,
      c.category_name AS category, i.quantity, ROUND(f.price * i.quantity, 2) AS subtotal
     FROM cart_items i JOIN food_items f ON f.food_id = i.food_id
     JOIN food_categories c ON c.category_id = f.category_id
     WHERE i.cart_id = ? ORDER BY f.food_name`, [cartId],
  );
  return { items, item_count: items.reduce((sum, item) => sum + Number(item.quantity), 0), total: Number(items.reduce((sum, item) => sum + Number(item.subtotal), 0).toFixed(2)) };
}

router.get('/cart', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  res.json({ cart: await readCart(req.auth.sub) });
}));

router.post('/cart/items', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const foodId = validPositiveInteger(req.body.food_id, 'Food item id', Number.MAX_SAFE_INTEGER);
  const quantity = validPositiveInteger(req.body.quantity ?? 1, 'Quantity', 10);
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const cartId = await getOrCreateCart(req.auth.sub, connection);
    const [foods] = await connection.execute('SELECT availability FROM food_items WHERE food_id = ? FOR UPDATE', [foodId]);
    if (!foods.length || !foods[0].availability) throw Object.assign(new Error('This food item is not available to add to the cart.'), { status: 409 });
    const [existingRows] = await connection.execute('SELECT quantity FROM cart_items WHERE cart_id = ? AND food_id = ? FOR UPDATE', [cartId, foodId]);
    const nextQuantity = Number(existingRows[0]?.quantity || 0) + quantity;
    if (nextQuantity > 10) throw Object.assign(new Error('Each food item is limited to 10 per cart.'), { status: 400 });
    await connection.execute(
      `INSERT INTO cart_items (cart_id, food_id, quantity) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)`, [cartId, foodId, nextQuantity],
    );
    await connection.commit();
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
  res.status(201).json({ cart: await readCart(req.auth.sub) });
}));

router.put('/cart/items/:foodId', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const foodId = validPositiveInteger(req.params.foodId, 'Food item id', Number.MAX_SAFE_INTEGER);
  const quantity = validPositiveInteger(req.body.quantity, 'Quantity', 10);
  const cartId = await getOrCreateCart(req.auth.sub);
  const [result] = await getPool().execute(
    `UPDATE cart_items i JOIN food_items f ON f.food_id = i.food_id
     SET i.quantity = ? WHERE i.cart_id = ? AND i.food_id = ? AND f.availability = TRUE`, [quantity, cartId, foodId],
  );
  if (!result.affectedRows) {
    const [existing] = await getPool().execute(
      `SELECT 1 FROM cart_items i JOIN food_items f ON f.food_id = i.food_id
       WHERE i.cart_id = ? AND i.food_id = ? AND f.availability = TRUE`, [cartId, foodId],
    );
    if (!existing.length) return res.status(404).json({ message: 'Cart item not found or food is unavailable.' });
  }
  res.json({ cart: await readCart(req.auth.sub) });
}));

router.delete('/cart/items/:foodId', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const foodId = validPositiveInteger(req.params.foodId, 'Food item id', Number.MAX_SAFE_INTEGER);
  const cartId = await getOrCreateCart(req.auth.sub);
  await getPool().execute('DELETE FROM cart_items WHERE cart_id = ? AND food_id = ?', [cartId, foodId]);
  res.json({ cart: await readCart(req.auth.sub) });
}));

router.delete('/cart', requireAuth, requireRole('student'), asyncRoute(async (req, res) => {
  const cartId = await getOrCreateCart(req.auth.sub);
  await getPool().execute('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
  res.json({ cart: { items: [], item_count: 0, total: 0 } });
}));

export default router;
