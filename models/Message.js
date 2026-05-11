const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    conversationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation',
        required: true,
    },
    replyTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Message',
        default: null,
    },
    content: {
        type: String,
        default: '',
    },
    mediaType: {
        type: String,
        enum: ['text', 'image', 'video', 'audio', 'emoji', 'sticker', 'document'],
        default: 'text',
    },
    mediaUrl: {
        type: String,
        default: null,
    },
    duration: {
        type: Number,
        default: null, // For audio/video duration in seconds
    },
    read: {
        type: Boolean,
        default: false,
    },
    readAt: {
        type: Date,
        default: null,
    },
    deleted: {
        type: Boolean,
        default: false,
    },
    edited: {
        type: Boolean,
        default: false,
    },
    editedAt: {
        type: Date,
        default: null,
    },
    reactions: [
        {
            userId: mongoose.Schema.Types.ObjectId,
            emoji: String,
        },
    ],
    timestamp: {
        type: Date,
        default: Date.now,
    },
});

module.exports = mongoose.model('Message', MessageSchema);
