const express = require('express');
const {
    sendMessage,
    getMessages,
    markAsRead,
    deleteMessage,
    uploadMedia,
} = require('../controllers/messageController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.post('/send', protect, sendMessage);
router.get('/:conversationId', protect, getMessages);
router.put('/:messageId/read', protect, markAsRead);
router.delete('/:messageId', protect, deleteMessage);
router.post('/upload', protect, upload.single('file'), uploadMedia);

module.exports = router;