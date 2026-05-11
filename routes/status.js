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

/**
 * @swagger
 * /api/status:
 *   post:
 *     summary: Create a status
 *     tags: [Status]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               content:
 *                 type: string
 *               mediaType:
 *                 type: string
 *               media:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Status created successfully
 *   get:
 *     summary: Get all visible statuses
 *     tags: [Status]
 *     responses:
 *       200:
 *         description: Status list
 */
router.post('/', protect, upload.single('media'), createStatus);
router.get('/', protect, getAllStatus);

/**
 * @swagger
 * /api/status/{id}/view:
 *   put:
 *     summary: Mark a status as viewed
 *     tags: [Status]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Status view recorded
 */
router.put('/:id/view', protect, viewStatus);

/**
 * @swagger
 * /api/status/{id}/like:
 *   put:
 *     summary: Toggle like on a status
 *     tags: [Status]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Status like updated
 */
router.put('/:id/like', protect, toggleLikeStatus);

/**
 * @swagger
 * /api/status/{id}:
 *   delete:
 *     summary: Delete a status
 *     tags: [Status]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Status deleted successfully
 */
router.delete('/:id', protect, deleteStatus);

module.exports = router;
