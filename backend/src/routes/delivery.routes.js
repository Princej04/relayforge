const { Router } = require('express');
const controller = require('../controllers/delivery.controller');

const deliveries = Router();
deliveries.get('/', controller.list);
deliveries.get('/:id', controller.getById);
deliveries.get('/:id/attempts', controller.getAttempts);
deliveries.post('/:id/replay', controller.replay);

const dlq = Router();
dlq.get('/', controller.listDeadLetters);
dlq.get('/:id', controller.getDeadLetter);
dlq.post('/:id/replay', controller.replay);

const metrics = Router();
metrics.get('/summary', controller.summary);

module.exports = { deliveries, dlq, metrics };