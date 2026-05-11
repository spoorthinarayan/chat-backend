const mongoose = require('mongoose');

const StatusSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    content: {
        type: String,
        required: true,
    },
    mediaUrl: {
        type: String,
        required: true,
    },
    mediaType: {
        type: String,
        enum: ['image', 'video', 'text'],
        default: 'image',
    },
    viewers: [
        {
            userId: mongoose.Schema.Types.ObjectId,
            viewedAt: Date,
        },
    ],
    likes: [
        {
            userId: mongoose.Schema.Types.ObjectId,
            likedAt: {
                type: Date,
                default: Date.now,
            },
        },
    ],
    createdAt: {
        type: Date,
        default: Date.now,
    },
    expiresAt: {
        type: Date,
        default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        index: { expireAfterSeconds: 0 }, // Auto-delete after expiration
    },
});

module.exports = mongoose.model('Status', StatusSchema);
