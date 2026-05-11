const express = require('express');
const {
    getAllUsers,
    getUserById,
    getOnlineUsers,
    updateUser,
    blockUser,
    unblockUser,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.get('/online/list', protect, getOnlineUsers);
router.get('/', protect, getAllUsers);
router.get('/:id', protect, getUserById);
router.put('/:id', protect, upload.single('avatar'), updateUser);
router.put('/:id/block', protect, blockUser);
router.put('/:id/unblock', protect, unblockUser);

module.exports = router;
