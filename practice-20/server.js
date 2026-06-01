const express  = require('express');
const mongoose = require('mongoose');

const app = express();
app.use(express.json());

mongoose.connect(process.env.MONGO_URL || 'mongodb://localhost:27017/practice20')
  .then(() => console.log('MongoDB подключена'))
  .catch(err => { console.error(err); process.exit(1); });

const userSchema = new mongoose.Schema({
  first_name: { type: String, required: true },
  last_name:  { type: String, required: true },
  age:        { type: Number },
  created_at: { type: Number, default: () => Math.floor(Date.now() / 1000) },
  updated_at: { type: Number, default: () => Math.floor(Date.now() / 1000) },
});
const User = mongoose.model('User', userSchema);

app.post('/api/users', async (req, res) => {
  const { first_name, last_name, age } = req.body;
  if (!first_name || !last_name)
    return res.status(400).json({ error: 'first_name and last_name are required' });
  const user = await new User({ first_name, last_name, age }).save();
  res.status(201).json(user);
});

app.get('/api/users', async (req, res) => {
  res.json(await User.find().sort({ created_at: 1 }));
});

app.get('/api/users/:id', async (req, res) => {
  const user = await User.findById(req.params.id).catch(() => null);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json(user);
});

app.patch('/api/users/:id', async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { ...req.body, updated_at: Math.floor(Date.now() / 1000) },
    { new: true, runValidators: true }
  ).catch(() => null);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json(user);
});

app.delete('/api/users/:id', async (req, res) => {
  const user = await User.findByIdAndDelete(req.params.id).catch(() => null);
  if (!user) return res.status(404).json({ error: 'Not found' });
  res.json({ message: 'Deleted', user });
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Практика 20 запущена: http://localhost:${PORT}`));
