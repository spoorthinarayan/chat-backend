const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const Notification = require('../models/Notification');
const User = require('../models/User');
const cloudinary = require('../config/cloudinary');

// @desc   Send a message
// @route  POST /api/messages/send
// @access Private
exports.sendMessage = async (req, res) => {
    try {
        const {
            recipientId,
            content,
            mediaType = 'text',
            mediaUrl = null,
            replyTo = null,
        } = req.body;
        const senderId = req.user.id;

        if (!recipientId || (!content && !mediaUrl)) {
            return res.status(400).json({
                success: false,
                message: 'Please provide recipient and message content or media',
            });
        }

        // Check if user is blocked
        const recipient = await User.findById(recipientId);
        if (!recipient) {
            return res.status(404).json({
                success: false,
                message: 'Recipient not found',
            });
        }

        if (recipient.blocked.includes(senderId)) {
            return res.status(403).json({
                success: false,
                message: 'You are blocked by this user',
            });
        }

        // Find or create conversation
        let conversation = await Conversation.findOne({
            isGroup: false,
            participants: { $all: [senderId, recipientId] },
        });

        if (!conversation) {
            conversation = await Conversation.create({
                participants: [senderId, recipientId],
                isGroup: false,
            });
        }

        let replyMessage = null;

        if (replyTo) {
            replyMessage = await Message.findOne({
                _id: replyTo,
                conversationId: conversation._id,
                deleted: false,
            }).populate('sender', 'name email avatar');

            if (!replyMessage) {
                return res.status(404).json({
                    success: false,
                    message: 'Reply target message not found',
                });
            }
        }

        // Create message
        const message = await Message.create({
            sender: senderId,
            recipient: recipientId,
            conversationId: conversation._id,
            content,
            mediaType,
            mediaUrl,
            replyTo,
        });

        // Update conversation's last message
        conversation.lastMessage = message._id;
        conversation.lastMessageTime = Date.now();
        await conversation.save();

        // Populate sender info
        await message.populate('sender', 'name email avatar');
        await message.populate({
            path: 'replyTo',
            populate: {
                path: 'sender',
                select: 'name email avatar',
            },
        });

        const previewSource = content || mediaType || 'New message';

        const notification = await Notification.create({
            recipient: recipientId,
            sender: senderId,
            conversationId: conversation._id,
            messageId: message._id,
            type: replyTo ? 'reply' : 'message',
            preview: previewSource.slice(0, 120),
        });

        await notification.populate('sender', 'name email avatar');

        res.status(201).json({
            success: true,
            message: 'Message sent successfully',
            data: {
                message,
                notification,
                replyPreview: replyMessage,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get conversation messages
// @route  GET /api/messages/:conversationId
// @access Private
exports.getMessages = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const { page = 1, limit = 50 } = req.query;

        const skip = (page - 1) * limit;

        const messages = await Message.find({
            conversationId,
            deleted: false,
        })
            .populate('sender', 'name email avatar')
            .populate('recipient', 'name email avatar')
            .populate({
                path: 'replyTo',
                populate: {
                    path: 'sender',
                    select: 'name email avatar',
                },
            })
            .sort({ timestamp: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        const total = await Message.countDocuments({
            conversationId,
            deleted: false,
        });

        res.status(200).json({
            success: true,
            data: messages.reverse(),
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Mark message as read
// @route  PUT /api/messages/:messageId/read
// @access Private
exports.markAsRead = async (req, res) => {
    try {
        const { messageId } = req.params;

        const messageDoc = await Message.findById(messageId);

        if (!messageDoc) {
            return res.status(404).json({
                success: false,
                message: 'Message not found',
            });
        }

        const message = await Message.findByIdAndUpdate(
            messageId,
            {
                read: true,
                readAt: Date.now(),
            },
            { new: true }
        );

        await Notification.updateMany(
            {
                messageId,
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
            message: 'Message marked as read',
            data: message,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Delete message
// @route  DELETE /api/messages/:messageId
// @access Private
exports.deleteMessage = async (req, res) => {
    try {
        const { messageId } = req.params;

        const message = await Message.findById(messageId);

        if (message.sender.toString() !== req.user.id) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to delete this message',
            });
        }

        message.deleted = true;
        await message.save();

        res.status(200).json({
            success: true,
            message: 'Message deleted successfully',
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Upload media
// @route  POST /api/messages/upload
// @access Private
exports.uploadMedia = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No file provided',
            });
        }

        if (!cloudinary) {
            return res.status(503).json({
                success: false,
                message: 'Cloudinary is not configured',
            });
        }

        const result = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    resource_type: 'auto',
                    folder: 'whatsapp_chat',
                },
                (error, uploadResult) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve(uploadResult);
                }
            );

            stream.end(req.file.buffer);
        });

        res.status(200).json({
            success: true,
            message: 'Media uploaded successfully',
            data: {
                url: result.secure_url,
                publicId: result.public_id,
                type: result.resource_type,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
