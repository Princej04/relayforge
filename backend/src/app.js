const express = require('express');
const prisma = require('./config/db');
const redis = require('./config/redis');
const requireApiKey = require('./middleware/apiKey');
const errorHandler = require('./middleware/errorHandler');
const destinationRoutes = require('./routes/destination.routes');
const eventRoutes = require('./routes/event.routes');
const deliveryRoutes = require('./routes/delivery.routes');
const { HttpError } = require('./utils/errors');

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

app.use('/api/v1', requireApiKey);
app.use('/api/v1/destinations', destinationRoutes);
app.use('/api/v1/events', eventRoutes);
app.use('/api/v1/deliveries', deliveryRoutes.deliveries);
app.use('/api/v1/dlq', deliveryRoutes.dlq);
app.use('/api/v1/metrics', deliveryRoutes.metrics);

app.use(() => {
  throw new HttpError(404, 'Route not found');
});
app.use(errorHandler);

module.exports = app;