import { Router } from 'express';
import { getPool } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { asyncRoute, cleanText, validMoney } from '../validation.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];

const foodSelect = `SELECT f.food_id, f.food_name, f.description, f.price,
  f.image, f.availability AS available, c.category_id, c.category_name AS category,
  f.created_at FROM food_items f JOIN food_categories c ON c.category_id = f.category_id`;

async function categoryId(connection, categoryName, description = null) {
  const name = cleanText(categoryName, 'Category', 60);
  await connection.execute('INSERT INTO food_categories (category_name) VALUES (?) ON DUPLICATE KEY UPDATE category_name = VALUES(category_name)', [name]);
  const [rows] = await connection.execute('SELECT category_id FROM food_categories WHERE category_name = ?', [name]);
  if (!rows.length) throw Object.assign(new Error('Food category was not found.'), { status: 400 });
  if (description) await connection.execute('UPDATE food_categories SET description = COALESCE(description, ?) WHERE category_id = ?', [description, rows[0].category_id]);
  return rows[0].category_id;
}

function foodInput(body) {
  const name = cleanText(body.food_name ?? body.name, 'Food name', 100);
  const description = cleanText(body.description ?? '', 'Description', 500, { required: false });
  const category = cleanText(body.category, 'Category', 60);
  const price = validMoney(body.price);
  const availability = body.available ?? body.availability;
  if (typeof availability !== 'boolean') throw Object.assign(new Error('Availability must be true or false.'), { status: 400 });
  const image = cleanText(body.image ?? '', 'Image', 500, { required: false });
  if (image && !/^(https?:\/\/|\/|sandwich$|coffee$|burger$|dosa$|rice$|plate$)/i.test(image)) throw Object.assign(new Error('Image must be a URL, local path, or supported illustration name.'), { status: 400 });
  return { name, description, category, price, availability, image: image || null };
}

router.get('/food/categories', asyncRoute(async (_req, res) => {
  const [rows] = await getPool().query('SELECT category_id, category_name, description FROM food_categories ORDER BY category_name');
  res.json({ categories: rows });
}));

router.post('/food/categories', ...adminOnly, asyncRoute(async (req, res) => {
  const name = cleanText(req.body.category_name ?? req.body.name, 'Category name', 60);
  const description = cleanText(req.body.description ?? '', 'Description', 255, { required: false });
  const [result] = await getPool().execute('INSERT INTO food_categories (category_name, description) VALUES (?, ?)', [name, description || null]);
  const [rows] = await getPool().execute('SELECT category_id, category_name, description FROM food_categories WHERE category_id = ?', [result.insertId]);
  res.status(201).json({ category: rows[0] });
}));

router.put('/food/categories/:id', ...adminOnly, asyncRoute(async (req, res) => {
  const name = cleanText(req.body.category_name ?? req.body.name, 'Category name', 60);
  const description = cleanText(req.body.description ?? '', 'Description', 255, { required: false });
  const [result] = await getPool().execute('UPDATE food_categories SET category_name = ?, description = ? WHERE category_id = ?', [name, description || null, req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Food category not found.' });
  const [rows] = await getPool().execute('SELECT category_id, category_name, description FROM food_categories WHERE category_id = ?', [req.params.id]);
  res.json({ category: rows[0] });
}));

router.delete('/food/categories/:id', ...adminOnly, asyncRoute(async (req, res) => {
  const [result] = await getPool().execute('DELETE FROM food_categories WHERE category_id = ?', [req.params.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Food category not found.' });
  res.status(204).end();
}));

router.get('/food', asyncRoute(async (req, res) => {
  const filters = [];
  const params = [];
  if (req.query.search) { filters.push('f.food_name LIKE ?'); params.push(`%${String(req.query.search).slice(0, 100)}%`); }
  if (req.query.category) { filters.push('c.category_name = ?'); params.push(String(req.query.category).slice(0, 60)); }
  if (req.query.available === 'true' || req.query.available === 'false') { filters.push('f.availability = ?'); params.push(req.query.available === 'true'); }
  const sort = req.query.sort === 'price-asc' ? 'f.price ASC' : req.query.sort === 'price-desc' ? 'f.price DESC' : 'f.food_name ASC';
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const [rows] = await getPool().execute(`${foodSelect} ${where} ORDER BY ${sort}`, params);
  res.json({ food: rows });
}));

router.get('/food/:id', asyncRoute(async (req, res) => {
  const [rows] = await getPool().execute(`${foodSelect} WHERE f.food_id = ?`, [req.params.id]);
  if (!rows.length) return res.status(404).json({ message: 'Food item not found.' });
  res.json({ food: rows[0] });
}));

router.post('/food', ...adminOnly, asyncRoute(async (req, res) => {
  const input = foodInput(req.body);
  const connection = await getPool().getConnection();
  try {
    const id = await categoryId(connection, input.category);
    const [result] = await connection.execute('INSERT INTO food_items (category_id, food_name, description, price, image, availability) VALUES (?, ?, ?, ?, ?, ?)', [id, input.name, input.description, input.price, input.image, input.availability]);
    const [rows] = await connection.execute(`${foodSelect} WHERE f.food_id = ?`, [result.insertId]);
    res.status(201).json({ food: rows[0] });
  } finally { connection.release(); }
}));

router.put('/food/:id', ...adminOnly, asyncRoute(async (req, res) => {
  const input = foodInput(req.body);
  const connection = await getPool().getConnection();
  try {
    const id = await categoryId(connection, input.category);
    const [result] = await connection.execute('UPDATE food_items SET category_id = ?, food_name = ?, description = ?, price = ?, image = ?, availability = ? WHERE food_id = ?', [id, input.name, input.description, input.price, input.image, input.availability, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Food item not found.' });
    const [rows] = await connection.execute(`${foodSelect} WHERE f.food_id = ?`, [req.params.id]);
    res.json({ food: rows[0] });
  } finally { connection.release(); }
}));

router.delete('/food/:id', ...adminOnly, asyncRoute(async (req, res) => {
  const pool = getPool();
  const [foods] = await pool.execute('SELECT food_id FROM food_items WHERE food_id = ?', [req.params.id]);
  if (!foods.length) return res.status(404).json({ message: 'Food item not found.' });
  const [activeOrders] = await pool.execute(
    `SELECT 1 FROM order_items i JOIN orders o ON o.order_id = i.order_id
     WHERE i.food_id = ? AND o.order_status IN ('Pending','Confirmed','Accepted','Preparing','Ready for Pickup') LIMIT 1`,
    [req.params.id],
  );
  if (activeOrders.length) return res.status(409).json({ message: 'This item is part of an active order and cannot be removed yet.' });
  const [references] = await pool.execute('SELECT 1 FROM order_items WHERE food_id = ? LIMIT 1', [req.params.id]);
  if (references.length) {
    await pool.execute('UPDATE food_items SET availability = FALSE WHERE food_id = ?', [req.params.id]);
    return res.json({ archived: true, message: 'This item was marked unavailable to preserve historical order records.' });
  }
  await pool.execute('DELETE FROM food_items WHERE food_id = ?', [req.params.id]);
  res.status(204).end();
}));

export default router;
