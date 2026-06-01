const express = require('express');
const app = express();

const PORT      = process.env.PORT      || 3000;
const SERVER_ID = process.env.SERVER_ID || 'backend';

app.get('/', (req, res) => {
  res.json({ server: SERVER_ID, message: `Hello from ${SERVER_ID}`, timestamp: new Date().toISOString() });
});

app.get('/health', (req, res) => res.json({ status: 'ok', server: SERVER_ID }));

app.listen(PORT, '0.0.0.0', () => console.log(`[${SERVER_ID}] listening on :${PORT}`));
