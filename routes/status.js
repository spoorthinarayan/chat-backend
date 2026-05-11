const express = require('express');
const {
    createStatus,
    getAllStatus,
    viewStatus,
    toggleLikeStatus,
    deleteStatus,
} = require('../controllers/statusController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.post('/', protect, upload.single('media'), createStatus);
router.get('/', protect, getAllStatus);
router.put('/:id/view', protect, viewStatus);
router.put('/:id/like', protect, toggleLikeStatus);
router.delete('/:id', protect, deleteStatus);

module.exports = router;
