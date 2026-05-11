const mongoose = require('mongoose');

const ConversationSchema = new mongoose.Schema({
    participants: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },
    ],
    groupName: {
        type: String,
        default: null, // Null for 1-on-1, filled for groups
    },
    isGroup: {
        type: Boolean,
        default: false,
    },
    groupAdmin: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
    },
    groupAvatar: {
        type: String,
        default: null,
    },
    description: {
        type: String,
        default: null,
    },
    muted: [
        {
            userId: mongoose.Schema.Types.ObjectId,
            mutedUntil: Date,
        },
    ],
    lastMessage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Message',
    },
    lastMessageTime: {
        type: Date,
        default: Date.now,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

module.exports = mongoose.model('Conversation', ConversationSchema);
