const { Router } = require('express');
const controller = require('../controllers/destination.controller');

const router = Router();

router.post('/', controller.create);
router.get('/', controller.list);
router.get('/:id', controller.getById);
router.patch('/:id', controller.update);
router.delete('/:id', controller.deactivate);

module.exports = router;