const express = require('express');
const { getCallHistory } = require('../controllers/callController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, getCallHistory);

module.exports = router;
