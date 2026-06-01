const express = require('express');
const bcrypt  = require('bcrypt');
const jwt     = require('jsonwebtoken');
const { createClient } = require('redis');
const path    = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT            = 3000;
const ACCESS_SECRET   = 'access_secret';
const REFRESH_SECRET  = 'refresh_secret';
const USERS_TTL       = 60;    // 1 минута
const PRODUCTS_TTL    = 600;   // 10 минут

const users        = [];
const products     = [];
const refreshTokens = new Set();

// ---- Redis ----
const redis = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379' });
redis.on('error', e => console.error('Redis:', e));

// ---- Токены ----
const signAccess  = u => jwt.sign({ sub: u.id, username: u.username, role: u.role }, ACCESS_SECRET,  { expiresIn: '15m' });
const signRefresh = u => jwt.sign({ sub: u.id, username: u.username, role: u.role }, REFRESH_SECRET, { expiresIn: '7d'  });

// ---- Middleware ----
function auth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'No token' });
  try {
    const payload = jwt.verify(token, ACCESS_SECRET);
    const user    = users.find(u => u.id === payload.sub);
    if (!user || user.blocked) return res.status(401).json({ error: 'Blocked or not found' });
    req.user = payload;
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
}

function role(...roles) {
  return (req, res, next) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' });
}

// ---- Cache helpers ----
function cacheMiddleware(keyFn, ttl) {
  return async (req, res, next) => {
    const key = keyFn(req);
    const hit  = await redis.get(key).catch(() => null);
    if (hit) return res.json({ source: 'cache', data: JSON.parse(hit) });
    req.cacheKey = key;
    req.cacheTTL = ttl;
    next();
  };
}

async function saveCache(key, data, ttl) {
  await redis.set(key, JSON.stringify(data), { EX: ttl }).catch(() => {});
}

async function delCache(...keys) {
  for (const k of keys.filter(Boolean)) await redis.del(k).catch(() => {});
}

// ---- Auth routes ----
app.post('/api/auth/register', async (req, res) => {
  const { username, password, role: r } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username+password required' });
  if (users.some(u => u.username === username)) return res.status(409).json({ error: 'Exists' });
  const user = { id: String(users.length + 1), username, passwordHash: await bcrypt.hash(password, 10), role: r || 'user', blocked: false };
  users.push(user);
  res.status(201).json({ id: user.id, username: user.username, role: user.role });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);
  if (!user || user.blocked || !(await bcrypt.compare(password, user.passwordHash)))
    return res.status(401).json({ error: 'Invalid credentials' });
  const accessToken  = signAccess(user);
  const refreshToken = signRefresh(user);
  refreshTokens.add(refreshToken);
  res.json({ accessToken, refreshToken });
});

app.post('/api/auth/refresh', (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken || !refreshTokens.has(refreshToken)) return res.status(401).json({ error: 'Invalid' });
  try {
    const p    = jwt.verify(refreshToken, REFRESH_SECRET);
    const user = users.find(u => u.id === p.sub);
    if (!user || user.blocked) return res.status(401).json({ error: 'Blocked' });
    refreshTokens.delete(refreshToken);
    const a = signAccess(user), r = signRefresh(user);
    refreshTokens.add(r);
    res.json({ accessToken: a, refreshToken: r });
  } catch { res.status(401).json({ error: 'Expired' }); }
});

app.get('/api/auth/me', auth, (req, res) => {
  const u = users.find(u => u.id === req.user.sub);
  res.json({ id: u.id, username: u.username, role: u.role });
});

// ---- Users (кэш) ----
app.get('/api/users', auth, role('admin'),
  cacheMiddleware(() => 'users:all', USERS_TTL),
  async (req, res) => {
    const data = users.map(u => ({ id: u.id, username: u.username, role: u.role, blocked: u.blocked }));
    await saveCache(req.cacheKey, data, req.cacheTTL);
    res.json({ source: 'server', data });
  }
);

app.get('/api/users/:id', auth, role('admin'),
  cacheMiddleware(req => `users:${req.params.id}`, USERS_TTL),
  async (req, res) => {
    const u = users.find(u => u.id === req.params.id);
    if (!u) return res.status(404).json({ error: 'Not found' });
    const data = { id: u.id, username: u.username, role: u.role, blocked: u.blocked };
    await saveCache(req.cacheKey, data, req.cacheTTL);
    res.json({ source: 'server', data });
  }
);

app.put('/api/users/:id', auth, role('admin'), async (req, res) => {
  const u = users.find(u => u.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Not found' });
  const { username, role: r, blocked } = req.body;
  if (username !== undefined) u.username = username;
  if (r        !== undefined) u.role     = r;
  if (blocked  !== undefined) u.blocked  = blocked;
  await delCache('users:all', `users:${u.id}`);
  res.json({ id: u.id, username: u.username, role: u.role, blocked: u.blocked });
});

app.delete('/api/users/:id', auth, role('admin'), async (req, res) => {
  const u = users.find(u => u.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'Not found' });
  u.blocked = true;
  await delCache('users:all', `users:${u.id}`);
  res.json({ message: 'Blocked', id: u.id });
});

// ---- Products (кэш) ----
app.get('/api/products', auth, role('user', 'seller', 'admin'),
  cacheMiddleware(() => 'products:all', PRODUCTS_TTL),
  async (req, res) => {
    await saveCache(req.cacheKey, products, req.cacheTTL);
    res.json({ source: 'server', data: products });
  }
);

app.get('/api/products/:id', auth, role('user', 'seller', 'admin'),
  cacheMiddleware(req => `products:${req.params.id}`, PRODUCTS_TTL),
  async (req, res) => {
    const p = products.find(p => p.id === req.params.id);
    if (!p) return res.status(404).json({ error: 'Not found' });
    await saveCache(req.cacheKey, p, req.cacheTTL);
    res.json({ source: 'server', data: p });
  }
);

app.post('/api/products', auth, role('seller', 'admin'), async (req, res) => {
  const { name, price, description } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const p = { id: String(products.length + 1), name, price, description };
  products.push(p);
  await delCache('products:all');
  res.status(201).json(p);
});

app.put('/api/products/:id', auth, role('seller', 'admin'), async (req, res) => {
  const p = products.find(p => p.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const { name, price, description } = req.body;
  if (name        !== undefined) p.name        = name;
  if (price       !== undefined) p.price       = price;
  if (description !== undefined) p.description = description;
  await delCache('products:all', `products:${p.id}`);
  res.json(p);
});

app.delete('/api/products/:id', auth, role('admin'), async (req, res) => {
  const idx = products.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const [deleted] = products.splice(idx, 1);
  await delCache('products:all', `products:${deleted.id}`);
  res.json({ message: 'Deleted', product: deleted });
});

redis.connect().then(() => {
  console.log('Redis подключён');
  app.listen(PORT, () => console.log(`Практика 21 запущена: http://localhost:${PORT}`));
});
