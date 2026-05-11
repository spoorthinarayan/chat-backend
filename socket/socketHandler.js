const Message = require('../models/Message');
const Call = require('../models/Call');
const Conversation = require('../models/Conversation');
const Notification = require('../models/Notification');
const User = require('../models/User');
const redisClient = require('../config/redis');

const activeUsers = new Map();

const getLatestActiveCall = async ({
    callerId,
    recipientId,
}) => {
    return Call.findOne({
        caller: callerId,
        recipient: recipientId,
        status: {
            $in: ['initiated', 'ringing', 'accepted'],
        },
    }).sort({ createdAt: -1 });
};

module.exports = (io) => {

    io.on('connection', (socket) => {

        console.log(`User connected: ${socket.id}`);

        /*
        ========================================
        USER CONNECTED
        ========================================
        */

        socket.on('user_connected', async (userId) => {

            try {

                if (!userId) {
                    return socket.emit('error', {
                        message: 'User ID missing',
                    });
                }

                activeUsers.set(userId.toString(), socket.id);

                /*
                JOIN PRIVATE ROOM
                */

                socket.join(userId.toString());

                /*
                UPDATE DATABASE
                */

                await User.findByIdAndUpdate(userId, {
                    isOnline: true,
                    lastSeen: new Date(),
                });

                /*
                STORE IN REDIS
                */

                if (redisClient) {
                    await redisClient.setEx(
                        `user:${userId}:socket`,
                        3600,
                        socket.id
                    );
                }

                /*
                BROADCAST ONLINE STATUS
                */

                io.emit('user_online', {
                    userId,
                    isOnline: true,
                });

                console.log(`User online: ${userId}`);

            } catch (error) {

                console.error('USER CONNECTION ERROR:', error);

                socket.emit('error', {
                    message: error.message,
                });
            }
        });

        /*
        ========================================
        SEND MESSAGE
        ========================================
        */

        socket.on('send_message', async (data) => {

            try {

                const {
                    senderId,
                    recipientId,
                    content = '',
                    mediaType = 'text',
                    mediaUrl = null,
                    replyTo = null,
                } = data;

                /*
                VALIDATION
                */

                if (!senderId || !recipientId || (!content && !mediaUrl)) {

                    return socket.emit('error', {
                        message: 'senderId, recipientId, and message content or media are required',
                    });
                }

                /*
                FIND CONVERSATION
                */

                let conversation = await Conversation.findOne({
                    isGroup: false,
                    participants: {
                        $all: [senderId, recipientId],
                    },
                });

                /*
                CREATE NEW CONVERSATION
                */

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

                        return socket.emit('error', {
                            message: 'Reply target message not found',
                        });
                    }
                }

                /*
                CREATE MESSAGE
                */

                const message = new Message({
                    sender: senderId,
                    recipient: recipientId,
                    conversationId: conversation._id,
                    content,
                    mediaType,
                    mediaUrl,
                    replyTo,
                    timestamp: new Date(),
                });

                /*
                ATTACH CONVERSATION ID
                */

                await message.save();

                /*
                POPULATE SENDER
                */

                await message.populate(
                    'sender',
                    'name email avatar'
                );

                await message.populate({
                    path: 'replyTo',
                    populate: {
                        path: 'sender',
                        select: 'name email avatar',
                    },
                });

                /*
                UPDATE CONVERSATION
                */

                conversation.lastMessage = message._id;

                conversation.lastMessageTime = new Date();

                await conversation.save();

                /*
                MESSAGE PAYLOAD
                */

                const payload = {
                    _id: message._id,
                    conversationId: conversation._id,
                    sender: message.sender,
                    recipient: recipientId,
                    content: message.content,
                    mediaType: message.mediaType,
                    mediaUrl: message.mediaUrl,
                    replyTo: message.replyTo,
                    timestamp: message.timestamp,
                    read: message.read,
                };

                const notification = await Notification.create({
                    recipient: recipientId,
                    sender: senderId,
                    conversationId: conversation._id,
                    messageId: message._id,
                    type: replyTo ? 'reply' : 'message',
                    preview: (content || mediaType || 'New message')
                        .slice(0, 120),
                });

                await notification.populate(
                    'sender',
                    'name email avatar'
                );

                const notificationPayload = {
                    _id: notification._id,
                    type: notification.type,
                    preview: notification.preview,
                    recipient: recipientId,
                    sender: notification.sender,
                    conversationId: conversation._id,
                    messageId: message._id,
                    read: notification.read,
                    createdAt: notification.createdAt,
                    message: payload,
                    replyPreview: replyMessage,
                };

                /*
                SEND TO RECIPIENT
                */

                io.to(recipientId.toString())
                    .emit('receive_message', payload);

                io.to(recipientId.toString())
                    .emit('notification_received', notificationPayload);

                /*
                SEND TO SENDER
                */

                socket.emit('message_sent', payload);

                console.log(
                    `Message ${senderId} -> ${recipientId}`
                );

            } catch (error) {

                console.error('SEND MESSAGE ERROR:', error);

                socket.emit('error', {
                    message: error.message,
                });
            }
        });

        /*
        ========================================
        TYPING
        ========================================
        */

        socket.on('typing', (data) => {

            const {
                recipientId,
                senderName,
            } = data;

            io.to(recipientId.toString())
                .emit('user_typing', {
                    senderName,
                });
        });

        /*
        ========================================
        STOP TYPING
        ========================================
        */

        socket.on('stop_typing', (data) => {

            const { recipientId } = data;

            io.to(recipientId.toString())
                .emit('user_stop_typing');
        });

        /*
        ========================================
        MESSAGE READ
        ========================================
        */

        socket.on('message_read', async (data) => {

            try {

                const {
                    messageId,
                    recipientId,
                    userId,
                } = data;

                await Message.findByIdAndUpdate(
                    messageId,
                    {
                        read: true,
                        readAt: new Date(),
                    }
                );

                if (userId) {

                    await Notification.updateMany(
                        {
                            messageId,
                            recipient: userId,
                            read: false,
                        },
                        {
                            read: true,
                            readAt: new Date(),
                        }
                    );
                }

                io.to(recipientId.toString())
                    .emit('message_read', {
                        messageId,
                    });

            } catch (error) {

                console.error(
                    'READ RECEIPT ERROR:',
                    error
                );
            }
        });

        /*
        ========================================
        CALL EVENTS
        ========================================
        */

        socket.on('initiate_call', async (data) => {

            let callRecord = null;

            try {
                callRecord = await Call.create({
                    caller: data.caller,
                    recipient: data.recipientId,
                    callType: data.callType,
                    status: 'ringing',
                });
            } catch (error) {
                console.error('CALL INIT ERROR:', error);
            }

            const {
                recipientId,
                callType,
                caller,
                callerName,
            } = data;

            io.to(recipientId.toString())
                .emit('incoming_call', {
                    callId: callRecord ? callRecord._id : null,
                    callerId: caller,
                    callerName,
                    callType,
                    socketId: socket.id,
                });
        });

        socket.on('accept_call', async (data) => {

            try {
                const callRecord = data.callId
                    ? await Call.findById(data.callId)
                    : await getLatestActiveCall({
                        callerId: data.callerId,
                        recipientId: data.userId,
                    });

                if (callRecord) {
                    callRecord.status = 'accepted';
                    callRecord.startTime = new Date();
                    await callRecord.save();
                }
            } catch (error) {
                console.error('CALL ACCEPT ERROR:', error);
            }

            io.to(data.callerId.toString())
                .emit('call_accepted', {
                    callId: data.callId || null,
                    acceptedBy: data.userId,
                    socketId: socket.id,
                });
        });

        socket.on('reject_call', async (data) => {

            try {
                const callRecord = data.callId
                    ? await Call.findById(data.callId)
                    : await getLatestActiveCall({
                        callerId: data.callerId,
                        recipientId: data.userId,
                    });

                if (callRecord) {
                    callRecord.status = 'rejected';
                    callRecord.endTime = new Date();
                    await callRecord.save();
                }
            } catch (error) {
                console.error('CALL REJECT ERROR:', error);
            }

            io.to(data.callerId.toString())
                .emit('call_rejected', {
                    callId: data.callId || null,
                    rejectedBy: data.userId,
                });
        });

        socket.on('end_call', async (data) => {

            try {
                const callRecord = data.callId
                    ? await Call.findById(data.callId)
                    : await getLatestActiveCall({
                        callerId: data.callerId,
                        recipientId: data.recipientId,
                    });

                if (callRecord) {
                    callRecord.status = 'ended';
                    callRecord.endTime = new Date();

                    if (callRecord.startTime) {
                        callRecord.duration = Math.max(
                            0,
                            Math.floor(
                                (callRecord.endTime - callRecord.startTime) /
                                1000
                            )
                        );
                    }

                    await callRecord.save();
                }
            } catch (error) {
                console.error('CALL END ERROR:', error);
            }

            io.to(data.recipientId.toString())
                .emit('call_ended', {
                    callId: data.callId || null,
                });
        });

        /*
        ========================================
        WEBRTC SIGNALING
        ========================================
        */

        socket.on('send_signal', (data) => {

            io.to(data.recipientId.toString())
                .emit('receive_signal', {
                    signal: data.signal,
                    callerId: data.callerId,
                });
        });

        socket.on('return_signal', (data) => {

            io.to(data.callerId.toString())
                .emit('receive_return_signal', {
                    signal: data.signal,
                });
        });

        /*
        ========================================
        DISCONNECT
        ========================================
        */

        socket.on('disconnect', async () => {

            try {

                let disconnectedUserId = null;

                for (let [userId, socketId] of activeUsers.entries()) {

                    if (socketId === socket.id) {

                        disconnectedUserId = userId;

                        activeUsers.delete(userId);

                        break;
                    }
                }

                if (disconnectedUserId) {

                    await User.findByIdAndUpdate(
                        disconnectedUserId,
                        {
                            isOnline: false,
                            lastSeen: new Date(),
                        }
                    );

                    if (redisClient) {

                        await redisClient.del(
                            `user:${disconnectedUserId}:socket`
                        );
                    }

                    io.emit('user_offline', {
                        userId: disconnectedUserId,
                        lastSeen: new Date(),
                    });

                    console.log(
                        `User offline: ${disconnectedUserId}`
                    );
                }

            } catch (error) {

                console.error(
                    'DISCONNECT ERROR:',
                    error
                );
            }
        });
    });

    return io;
};
