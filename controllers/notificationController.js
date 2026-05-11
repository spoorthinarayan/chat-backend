const Notification = require('../models/Notification');

// @desc   Get notifications for the logged in user
// @route  GET /api/notifications
// @access Private
exports.getNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipient: req.user.id,
        })
            .populate('sender', 'name email avatar')
            .populate({
                path: 'messageId',
                populate: {
                    path: 'replyTo',
                    populate: {
                        path: 'sender',
                        select: 'name email avatar',
                    },
                },
            })
            .sort({ createdAt: -1 });

        const unreadCount = notifications.filter(
            (notification) => !notification.read
        ).length;

        res.status(200).json({
            success: true,
            unreadCount,
            count: notifications.length,
            data: notifications,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Mark a notification as read
// @route  PUT /api/notifications/:id/read
// @access Private
exports.markNotificationAsRead = async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            {
                _id: req.params.id,
                recipient: req.user.id,
            },
            {
                read: true,
                readAt: Date.now(),
            },
            {
                new: true,
            }
        );

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: 'Notification not found',
            });
        }

        res.status(200).json({
            success: true,
            message: 'Notification marked as read',
            data: notification,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Mark all notifications as read
// @route  PUT /api/notifications/read-all
// @access Private
exports.markAllNotificationsAsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            {
                recipient: req.user.id,
                read: false,
            },
            {
                read: true,
                readAt: Date.now(),
            }
        );

        res.status(200).json({
            success: true,
            message: 'All notifications marked as read',
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
