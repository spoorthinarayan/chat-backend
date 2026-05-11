const mongoose = require('mongoose');

const CallSchema = new mongoose.Schema({
    caller: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    callType: {
        type: String,
        enum: ['audio', 'video'],
        default: 'audio',
    },
    status: {
        type: String,
        enum: ['initiated', 'ringing', 'accepted', 'rejected', 'missed', 'ended'],
        default: 'initiated',
    },
    startTime: {
        type: Date,
        default: null,
    },
    endTime: {
        type: Date,
        default: null,
    },
    duration: {
        type: Number,
        default: 0, // Duration in seconds
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

module.exports = mongoose.model('Call', CallSchema);