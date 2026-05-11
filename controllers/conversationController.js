const Conversation = require('../models/Conversation');
const Message = require('../models/Message');

// @desc   Get all conversations for the logged in user
// @route  GET /api/conversations
// @access Private
exports.getConversations = async (req, res) => {
    try {
        const conversations = await Conversation.find({
            participants: req.user.id,
        })
            .populate('participants', 'name email avatar status isOnline lastSeen')
            .populate({
                path: 'lastMessage',
                populate: [
                    {
                        path: 'sender recipient',
                        select: 'name email avatar',
                    },
                    {
                        path: 'replyTo',
                        populate: {
                            path: 'sender',
                            select: 'name email avatar',
                        },
                    },
                ],
            })
            .sort({ lastMessageTime: -1 });

        const enrichedConversations = await Promise.all(
            conversations.map(async (conversation) => {
                const unreadCount = await Message.countDocuments({
                    conversationId: conversation._id,
                    recipient: req.user.id,
                    read: false,
                    deleted: false,
                });

                const otherParticipant = conversation.participants.find(
                    (participant) =>
                        participant._id.toString() !== req.user.id
                );

                return {
                    ...conversation.toObject(),
                    unreadCount,
                    lastActivityAt: conversation.lastMessageTime,
                    otherParticipant: otherParticipant || null,
                };
            })
        );

        res.status(200).json({
            success: true,
            count: enrichedConversations.length,
            data: enrichedConversations,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get conversation by ID
// @route  GET /api/conversations/:id
// @access Private
exports.getConversationById = async (req, res) => {
    try {
        const conversation = await Conversation.findOne({
            _id: req.params.id,
            participants: req.user.id,
        })
            .populate('participants', 'name email avatar status isOnline lastSeen')
            .populate({
                path: 'lastMessage',
                populate: [
                    {
                        path: 'sender recipient',
                        select: 'name email avatar',
                    },
                    {
                        path: 'replyTo',
                        populate: {
                            path: 'sender',
                            select: 'name email avatar',
                        },
                    },
                ],
            });

        const unreadCount = await Message.countDocuments({
            conversationId: req.params.id,
            recipient: req.user.id,
            read: false,
            deleted: false,
        });

        if (!conversation) {
            return res.status(404).json({
                success: false,
                message: 'Conversation not found',
            });
        }

        res.status(200).json({
            success: true,
            data: {
                ...conversation.toObject(),
                unreadCount,
                lastActivityAt: conversation.lastMessageTime,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
