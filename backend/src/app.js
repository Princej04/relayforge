const express = require('express');
const prisma = require('./config/db');
const redis = require('./config/redis');

const app = express();
app.use(express.json({ limit: '100kb' }));

app.get('/health', async (req, res) => {
  const [db, cache] = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);
  const checks = {
    postgres: db.status === 'fulfilled' ? 'up' : 'down',
    redis: cache.status === 'fulfilled' ? 'up' : 'down',
  };
  const healthy = Object.values(checks).every((v) => v === 'up');
  res.status(healthy ? 200 : 503).json({ success: healthy, data: checks });
});

module.exports = app;