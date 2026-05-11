const Status = require('../models/Status');
const cloudinary = require('../config/cloudinary');

// @desc   Create status
// @route  POST /api/status
// @access Private
exports.createStatus = async (req, res) => {
    try {
        const { content, mediaType } = req.body;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please upload media for status',
            });
        }

        if (!cloudinary) {
            return res.status(503).json({
                success: false,
                message: 'Cloudinary is not configured',
            });
        }

        // Upload media to Cloudinary
        const result = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    resource_type: 'auto',
                    folder: 'whatsapp_status',
                },
                (error, result) => {
                    if (error) reject(error);
                    else resolve(result);
                }
            );
            stream.end(req.file.buffer);
        });

        const status = await Status.create({
            userId: req.user.id,
            content,
            mediaUrl: result.secure_url,
            mediaType,
        });

        await status.populate('userId', 'name avatar');

        res.status(201).json({
            success: true,
            message: 'Status uploaded successfully',
            data: status,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get all status
// @route  GET /api/status
// @access Private
exports.getAllStatus = async (req, res) => {
    try {
        const statuses = await Status.find({
            expiresAt: { $gt: new Date() },
        }).populate('userId', 'name avatar');

        res.status(200).json({
            success: true,
            count: statuses.length,
            data: statuses,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   View status
// @route  PUT /api/status/:id/view
// @access Private
exports.viewStatus = async (req, res) => {
    try {
        const status = await Status.findByIdAndUpdate(
            req.params.id,
            {
                $addToSet: {
                    viewers: {
                        userId: req.user.id,
                        viewedAt: new Date(),
                    },
                },
            },
            { new: true }
        );

        res.status(200).json({
            success: true,
            message: 'Status viewed',
            data: status,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Delete status
// @route  DELETE /api/status/:id
// @access Private
exports.deleteStatus = async (req, res) => {
    try {
        const status = await Status.findById(req.params.id);

        if (status.userId.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to delete this status',
            });
        }

        await Status.findByIdAndDelete(req.params.id);

        res.status(200).json({
            success: true,
            message: 'Status deleted successfully',
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Like or unlike status
// @route  PUT /api/status/:id/like
// @access Private
exports.toggleLikeStatus = async (req, res) => {
    try {
        const status = await Status.findById(req.params.id);

        if (!status) {
            return res.status(404).json({
                success: false,
                message: 'Status not found',
            });
        }

        const existingLike = status.likes.find(
            (like) =>
                like.userId.toString() === req.user.id
        );

        if (existingLike) {
            status.likes = status.likes.filter(
                (like) =>
                    like.userId.toString() !== req.user.id
            );
        } else {
            status.likes.push({
                userId: req.user.id,
                likedAt: new Date(),
            });
        }

        await status.save();

        res.status(200).json({
            success: true,
            message: existingLike
                ? 'Status unliked'
                : 'Status liked',
            data: status,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
