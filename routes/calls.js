const express = require('express');
const { getCallHistory } = require('../controllers/callController');
const { protect } = require('../middleware/auth');

const router = express.Router();

/**
 * @swagger
 * /api/calls:
 *   get:
 *     summary: Get call history for current user
 *     tags: [Calls]
 *     responses:
 *       200:
 *         description: Call history
 */
router.get('/', protect, getCallHistory);

module.exports = router;
