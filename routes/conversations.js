const express = require('express');
const {
    getConversations,
    getConversationById,
} = require('../controllers/conversationController');
const { protect } = require('../middleware/auth');

const router = express.Router();

/**
 * @swagger
 * /api/conversations:
 *   get:
 *     summary: Get all conversations for current user
 *     tags: [Conversations]
 *     responses:
 *       200:
 *         description: Conversation list
 */
router.get('/', protect, getConversations);

/**
 * @swagger
 * /api/conversations/{id}:
 *   get:
 *     summary: Get conversation by id
 *     tags: [Conversations]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Conversation details
 */
router.get('/:id', protect, getConversationById);

module.exports = router;
