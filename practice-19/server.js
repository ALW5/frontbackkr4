const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const pool = new Pool({
  user:     process.env.PG_USER     || 'postgres',
  host:     process.env.PG_HOST     || 'localhost',
  database: process.env.PG_DB       || 'mydatabase',
  password: process.env.PG_PASSWORD || 'password',
  port:     process.env.PG_PORT     || 5432,
});

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id         SERIAL PRIMARY KEY,
      first_name VARCHAR(100) NOT NULL,
      last_name  VARCHAR(100) NOT NULL,
      age        INTEGER,
      created_at BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT,
      updated_at BIGINT DEFAULT EXTRACT(EPOCH FROM NOW())::BIGINT
    )
  `);
  console.log('Таблица users готова');
}

// POST /api/users
app.post('/api/users', async (req, res) => {
  const { first_name, last_name, age } = req.body;
  if (!first_name || !last_name)
    return res.status(400).json({ error: 'first_name and last_name are required' });
  const result = await pool.query(
    `INSERT INTO users (first_name, last_name, age) VALUES ($1,$2,$3) RETURNING *`,
    [first_name, last_name, age]
  );
  res.status(201).json(result.rows[0]);
});

// GET /api/users
app.get('/api/users', async (req, res) => {
  const result = await pool.query('SELECT * FROM users ORDER BY id');
  res.json(result.rows);
});

// GET /api/users/:id
app.get('/api/users/:id', async (req, res) => {
  const result = await pool.query('SELECT * FROM users WHERE id=$1', [req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
});

// PATCH /api/users/:id
app.patch('/api/users/:id', async (req, res) => {
  const { first_name, last_name, age } = req.body;
  const now = Math.floor(Date.now() / 1000);
  const result = await pool.query(
    `UPDATE users SET
      first_name = COALESCE($1, first_name),
      last_name  = COALESCE($2, last_name),
      age        = COALESCE($3, age),
      updated_at = $4
     WHERE id=$5 RETURNING *`,
    [first_name, last_name, age, now, req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
});

// DELETE /api/users/:id
app.delete('/api/users/:id', async (req, res) => {
  const result = await pool.query('DELETE FROM users WHERE id=$1 RETURNING *', [req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json({ message: 'Deleted', user: result.rows[0] });
});

const PORT = 3000;
initDB().then(() =>
  app.listen(PORT, () => console.log(`Практика 19 запущена: http://localhost:${PORT}`))
);
