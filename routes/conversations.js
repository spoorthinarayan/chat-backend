const express = require('express');
const {
    getConversations,
    getConversationById,
} = require('../controllers/conversationController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, getConversations);
router.get('/:id', protect, getConversationById);

module.exports = router;
