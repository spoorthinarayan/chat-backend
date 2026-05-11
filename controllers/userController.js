const User = require('../models/User');
const cloudinary = require('../config/cloudinary');

// @desc   Get all users
// @route  GET /api/users
// @access Private
exports.getAllUsers = async (req, res) => {
    try {
        const { search } = req.query;
        let query = {};

        if (search) {
            query = {
                $or: [
                    { name: { $regex: search, $options: 'i' } },
                    { email: { $regex: search, $options: 'i' } },
                    { phone: { $regex: search, $options: 'i' } },
                ],
            };
        }

        const users = await User.find(query).select('-password');

        res.status(200).json({
            success: true,
            count: users.length,
            data: users,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get user by ID
// @route  GET /api/users/:id
// @access Private
exports.getUserById = async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('-password');

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
            });
        }

        res.status(200).json({
            success: true,
            data: user,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Update user profile
// @route  PUT /api/users/:id
// @access Private
exports.updateUser = async (req, res) => {
    try {
        const { name, status } = req.body;

        let updateData = { name, status };

        // Handle avatar upload
        if (req.file) {
            if (!cloudinary) {
                return res.status(503).json({
                    success: false,
                    message: 'Cloudinary is not configured',
                });
            }

            try {
                const result = await new Promise((resolve, reject) => {
                    const stream = cloudinary.uploader.upload_stream(
                        {
                            resource_type: 'auto',
                            folder: 'whatsapp_avatars',
                        },
                        (error, result) => {
                            if (error) reject(error);
                            else resolve(result);
                        }
                    );
                    stream.end(req.file.buffer);
                });

                updateData.avatar = result.secure_url;
            } catch (error) {
                return res.status(500).json({
                    success: false,
                    message: 'Avatar upload failed: ' + error.message,
                });
            }
        }

        const user = await User.findByIdAndUpdate(req.params.id, updateData, {
            new: true,
            runValidators: true,
        });

        res.status(200).json({
            success: true,
            message: 'User updated successfully',
            data: user,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Block user
// @route  PUT /api/users/:id/block
// @access Private
exports.blockUser = async (req, res) => {
    try {
        const { blockUserId } = req.body;

        const user = await User.findByIdAndUpdate(
            req.user.id,
            {
                $addToSet: { blocked: blockUserId },
            },
            { new: true }
        );

        res.status(200).json({
            success: true,
            message: 'User blocked successfully',
            data: user,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Unblock user
// @route  PUT /api/users/:id/unblock
// @access Private
exports.unblockUser = async (req, res) => {
    try {
        const { blockUserId } = req.body;

        const user = await User.findByIdAndUpdate(
            req.user.id,
            {
                $pull: { blocked: blockUserId },
            },
            { new: true }
        );

        res.status(200).json({
            success: true,
            message: 'User unblocked successfully',
            data: user,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get online users
// @route  GET /api/users/online/list
// @access Private
exports.getOnlineUsers = async (req, res) => {
    try {
        const users = await User.find({
            isOnline: true,
        }).select('-password');

        res.status(200).json({
            success: true,
            count: users.length,
            data: users,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
