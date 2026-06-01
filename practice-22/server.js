const express = require('express');
const app = express();

const PORT      = process.env.PORT      || 3000;
const SERVER_ID = process.env.SERVER_ID || `server-${PORT}`;

app.get('/', (req, res) => {
  res.json({ server: SERVER_ID, message: `Hello from ${SERVER_ID}`, timestamp: new Date().toISOString() });
});

app.get('/health', (req, res) => res.json({ status: 'ok', server: SERVER_ID }));

app.listen(PORT, () => console.log(`[${SERVER_ID}] запущен на порту ${PORT}`));
