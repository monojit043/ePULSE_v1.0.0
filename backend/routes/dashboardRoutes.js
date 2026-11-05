const router = require('express').Router();
const ctrl   = require('../controllers/dashboardController');
const { requireLogin } = require('../middleware/auth');

// Gateway "Progress" dashboard (read-only)
router.get('/dashboard/filters', requireLogin, ctrl.getFilters);

module.exports = router;
