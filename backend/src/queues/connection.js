const Redis = require('ioredis');

function createConnection() {
  const connection = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null });
  connection.on('error', (err) => console.error('Redis error:', err.message));
  return connection;
}

module.exports = createConnection;