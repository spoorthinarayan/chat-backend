import React, {
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'https://esm.sh/react@18.3.1';
import { createRoot } from 'https://esm.sh/react-dom@18.3.1/client';
import htm from 'https://esm.sh/htm@3.1.1';
import { io } from 'https://esm.sh/socket.io-client@4.8.3';

const html = htm.bind(React.createElement);
const API_BASE = window.location.origin;
const STORAGE_KEY = 'chat-app-token';
const ICE_CONFIG = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

function App() {
    const [token, setToken] = useState(
        localStorage.getItem(STORAGE_KEY) || ''
    );
    const [authMode, setAuthMode] = useState('login');
    const [authLoading, setAuthLoading] = useState(false);
    const [authForm, setAuthForm] = useState({
        name: '',
        email: '',
        password: '',
        phone: '',
        otp: '',
    });
    const [currentUser, setCurrentUser] = useState(null);
    const [users, setUsers] = useState([]);
    const [onlineUsers, setOnlineUsers] = useState([]);
    const [conversations, setConversations] = useState([]);
    const [notifications, setNotifications] = useState([]);
    const [statuses, setStatuses] = useState([]);
    const [callHistory, setCallHistory] = useState([]);
    const [activeConversation, setActiveConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [search, setSearch] = useState('');
    const [messageText, setMessageText] = useState('');
    const [replyTarget, setReplyTarget] = useState(null);
    const [messageFile, setMessageFile] = useState(null);
    const [statusForm, setStatusForm] = useState({
        content: '',
        mediaType: 'image',
        media: null,
    });
    const [avatarFile, setAvatarFile] = useState(null);
    const [toasts, setToasts] = useState([]);
    const [busy, setBusy] = useState(false);
    const [incomingCall, setIncomingCall] = useState(null);
    const [currentCall, setCurrentCall] = useState(null);
    const [localStream, setLocalStream] = useState(null);
    const [remoteStream, setRemoteStream] = useState(null);

    const socketRef = useRef(null);
    const peerRef = useRef(null);
    const localVideoRef = useRef(null);
    const remoteVideoRef = useRef(null);

    const filteredUsers = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) {
            return users;
        }

        return users.filter((user) =>
            [user.name, user.email, user.phone]
                .filter(Boolean)
                .some((value) =>
                    value.toLowerCase().includes(term)
                )
        );
    }, [search, users]);

    useEffect(() => {
        if (!token) {
            setCurrentUser(null);
            return;
        }

        bootstrap();
    }, [token]);

    useEffect(() => {
        if (!currentUser || !token) {
            return undefined;
        }

        const socket = io(API_BASE, {
            transports: ['websocket', 'polling'],
        });

        socketRef.current = socket;

        socket.on('connect', () => {
            socket.emit('user_connected', currentUser._id || currentUser.id);
            pushToast('Connected', 'Realtime chat connected');
        });

        socket.on('receive_message', (payload) => {
            handleIncomingMessage(payload, false);
        });

        socket.on('message_sent', (payload) => {
            handleIncomingMessage(payload, true);
        });

        socket.on('notification_received', (payload) => {
            setNotifications((prev) => [payload, ...prev]);
            pushToast(
                'New notification',
                payload.preview || 'You have a new message'
            );
        });

        socket.on('user_online', refreshOnlineUsers);
        socket.on('user_offline', refreshOnlineUsers);

        socket.on('incoming_call', (payload) => {
            setIncomingCall(payload);
            pushToast('Incoming call', `${payload.callerName} is calling`);
        });

        socket.on('call_accepted', async (payload) => {
            setCurrentCall((prev) =>
                prev
                    ? {
                        ...prev,
                        status: 'accepted',
                        callId: payload.callId || prev.callId,
                    }
                    : prev
            );

            await createPeerConnection({
                isCaller: true,
                peerUserId: currentCall?.peerUserId || selectedUser?._id,
                callType: currentCall?.callType || 'video',
            });
        });

        socket.on('call_rejected', () => {
            pushToast('Call ended', 'Call was rejected');
            teardownCall();
        });

        socket.on('call_ended', () => {
            pushToast('Call ended', 'The other user ended the call');
            teardownCall();
        });

        socket.on('receive_signal', async (payload) => {
            await handleSignal(payload);
        });

        socket.on('receive_return_signal', async (payload) => {
            await handleSignal(payload);
        });

        socket.on('message_read', ({ messageId }) => {
            setMessages((prev) =>
                prev.map((message) =>
                    message._id === messageId
                        ? { ...message, read: true }
                        : message
                )
            );
        });

        socket.on('error', (payload) => {
            pushToast('Socket error', payload.message || 'Unknown socket error');
        });

        return () => {
            socket.disconnect();
            socketRef.current = null;
            teardownCall();
        };
    }, [currentUser, token]);

    useEffect(() => {
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStream || null;
        }
    }, [localStream]);

    useEffect(() => {
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream || null;
        }
    }, [remoteStream]);

    async function api(path, options = {}) {
        const headers = options.formData
            ? { ...(options.headers || {}) }
            : {
                'Content-Type': 'application/json',
                ...(options.headers || {}),
            };

        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const response = await fetch(`${API_BASE}${path}`, {
            method: options.method || 'GET',
            headers,
            body: options.body,
        });

        const contentType = response.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
            ? await response.json()
            : await response.text();

        if (!response.ok) {
            throw new Error(
                data.message || data || 'Request failed'
            );
        }

        return data;
    }

    function pushToast(title, message) {
        const toast = {
            id: `${Date.now()}-${Math.random()}`,
            title,
            message,
        };

        setToasts((prev) => [toast, ...prev.slice(0, 3)]);

        window.setTimeout(() => {
            setToasts((prev) =>
                prev.filter((item) => item.id !== toast.id)
            );
        }, 4000);
    }

    function updateAuthField(field, value) {
        setAuthForm((prev) => ({
            ...prev,
            [field]: value,
        }));
    }

    function applyAuth(nextToken, user) {
        localStorage.setItem(STORAGE_KEY, nextToken);
        setToken(nextToken);
        setCurrentUser(user);
        pushToast('Welcome', 'Authentication successful');
    }

    function logout() {
        localStorage.removeItem(STORAGE_KEY);
        setToken('');
        setCurrentUser(null);
        setUsers([]);
        setConversations([]);
        setMessages([]);
        setNotifications([]);
        teardownCall();
    }

    async function bootstrap() {
        try {
            const meResponse = await api('/api/auth/me');
            setCurrentUser(meResponse.user);
            await Promise.all([
                refreshUsers(),
                refreshConversations(),
                refreshNotifications(),
                refreshStatuses(),
                refreshCalls(),
                refreshOnlineUsers(),
            ]);
        } catch (error) {
            pushToast('Session expired', error.message);
            logout();
        }
    }

    async function submitAuth(event) {
        event.preventDefault();
        setAuthLoading(true);

        try {
            if (authMode === 'login') {
                const data = await api('/api/auth/login', {
                    method: 'POST',
                    body: JSON.stringify({
                        email: authForm.email,
                        password: authForm.password,
                    }),
                });
                applyAuth(data.token, data.user);
            } else if (authMode === 'register') {
                const data = await api('/api/auth/register', {
                    method: 'POST',
                    body: JSON.stringify({
                        name: authForm.name,
                        email: authForm.email,
                        password: authForm.password,
                        phone: authForm.phone,
                    }),
                });
                applyAuth(data.token, data.user);
            } else if (authMode === 'otp-request') {
                const data = await api('/api/auth/request-otp', {
                    method: 'POST',
                    body: JSON.stringify({
                        phone: authForm.phone,
                    }),
                });
                pushToast('OTP generated', data.message);
                setAuthMode('otp-verify');
            } else if (authMode === 'otp-verify') {
                const data = await api('/api/auth/verify-otp', {
                    method: 'POST',
                    body: JSON.stringify({
                        phone: authForm.phone,
                        otp: authForm.otp,
                        name: authForm.name,
                        email: authForm.email,
                    }),
                });
                applyAuth(data.token, data.user);
            }
        } catch (error) {
            pushToast('Authentication failed', error.message);
        } finally {
            setAuthLoading(false);
        }
    }

    async function refreshUsers() {
        const data = await api('/api/users');
        setUsers((data.data || []).filter(
            (user) => user._id !== currentUser?._id
        ));
    }

    async function refreshOnlineUsers() {
        const data = await api('/api/users/online/list');
        setOnlineUsers(data.data || []);
    }

    async function refreshConversations() {
        const data = await api('/api/conversations');
        setConversations(data.data || []);
    }

    async function refreshNotifications() {
        const data = await api('/api/notifications');
        setNotifications(data.data || []);
    }

    async function refreshStatuses() {
        const data = await api('/api/status');
        setStatuses(data.data || []);
    }

    async function refreshCalls() {
        const data = await api('/api/calls');
        setCallHistory(data.data || []);
    }

    function getOtherParticipant(conversation) {
        if (!conversation || !conversation.participants) {
            return null;
        }

        return (
            conversation.participants.find(
                (participant) =>
                    participant._id !== currentUser?._id
            ) || null
        );
    }

    function getConversationForUser(user) {
        return conversations.find((conversation) =>
            (conversation.participants || []).some(
                (participant) => participant._id === user._id
            )
        );
    }

    async function selectConversation(conversation, user = null) {
        setActiveConversation(conversation);
        setSelectedUser(user || getOtherParticipant(conversation));
        setReplyTarget(null);

        const data = await api(`/api/messages/${conversation._id}`);
        setMessages(data.data || []);
    }

    async function chooseUser(user) {
        setSelectedUser(user);
        const conversation = getConversationForUser(user);

        if (conversation) {
            await selectConversation(conversation, user);
            return;
        }

        setActiveConversation(null);
        setMessages([]);
    }

    function detectMediaType(file) {
        if (!file) {
            return 'text';
        }

        if (file.type.startsWith('image/')) {
            return 'image';
        }

        if (file.type.startsWith('video/')) {
            return 'video';
        }

        if (file.type.startsWith('audio/')) {
            return 'audio';
        }

        return 'document';
    }

    function handleIncomingMessage(payload, outgoing) {
        const currentChatId = selectedUser?._id;
        const senderId = payload.sender?._id || payload.sender;
        const recipientId = payload.recipient?._id || payload.recipient;
        const isCurrentChat =
            currentChatId &&
            (senderId === currentChatId || recipientId === currentChatId);

        if (isCurrentChat || outgoing) {
            setMessages((prev) => [...prev, payload]);
        }

        refreshConversations();
        refreshNotifications();

        if (!outgoing) {
            pushToast(
                payload.sender?.name || 'New message',
                payload.content || payload.mediaType
            );
        }
    }

    async function sendMessage() {
        if (!selectedUser || !socketRef.current) {
            pushToast('No chat selected', 'Choose a user first');
            return;
        }

        if (!messageText.trim() && !messageFile) {
            return;
        }

        setBusy(true);

        try {
            let mediaUrl = null;
            let mediaType = 'text';
            let content = messageText.trim();

            if (messageFile) {
                const uploadBody = new FormData();
                uploadBody.append('file', messageFile);

                const uploadData = await api('/api/messages/upload', {
                    method: 'POST',
                    body: uploadBody,
                    formData: true,
                });

                mediaUrl = uploadData.data.url;
                mediaType = detectMediaType(messageFile);
                content = content || messageFile.name;
            }

            socketRef.current.emit('send_message', {
                senderId: currentUser._id || currentUser.id,
                recipientId: selectedUser._id,
                content,
                mediaType,
                mediaUrl,
                replyTo: replyTarget?._id || null,
            });

            setMessageText('');
            setMessageFile(null);
            setReplyTarget(null);
        } catch (error) {
            pushToast('Send failed', error.message);
        } finally {
            setBusy(false);
        }
    }

    async function uploadStatus() {
        if (!statusForm.media) {
            pushToast('Status upload', 'Choose a media file');
            return;
        }

        setBusy(true);

        try {
            const formData = new FormData();
            formData.append('content', statusForm.content);
            formData.append('mediaType', statusForm.mediaType);
            formData.append('media', statusForm.media);

            await api('/api/status', {
                method: 'POST',
                body: formData,
                formData: true,
            });

            setStatusForm({
                content: '',
                mediaType: 'image',
                media: null,
            });
            await refreshStatuses();
            pushToast('Status uploaded', 'Your status is live');
        } catch (error) {
            pushToast('Status failed', error.message);
        } finally {
            setBusy(false);
        }
    }

    async function toggleStatusLike(statusId) {
        try {
            await api(`/api/status/${statusId}/like`, {
                method: 'PUT',
            });
            await refreshStatuses();
        } catch (error) {
            pushToast('Like failed', error.message);
        }
    }

    async function uploadAvatar() {
        if (!avatarFile || !currentUser) {
            return;
        }

        try {
            const formData = new FormData();
            formData.append('avatar', avatarFile);
            formData.append('name', currentUser.name || '');
            formData.append('status', currentUser.status || '');

            const data = await api(`/api/users/${currentUser._id}`, {
                method: 'PUT',
                body: formData,
                formData: true,
            });

            setCurrentUser(data.data);
            setAvatarFile(null);
            pushToast('Profile updated', 'Display picture updated');
        } catch (error) {
            pushToast('Avatar upload failed', error.message);
        }
    }

    async function markNotificationRead(notificationId) {
        try {
            await api(`/api/notifications/${notificationId}/read`, {
                method: 'PUT',
            });
            await refreshNotifications();
        } catch (error) {
            pushToast('Notification failed', error.message);
        }
    }

    async function markAllNotificationsRead() {
        try {
            await api('/api/notifications/read-all', {
                method: 'PUT',
            });
            await refreshNotifications();
        } catch (error) {
            pushToast('Notification failed', error.message);
        }
    }

    async function markMessageRead(messageId) {
        try {
            await api(`/api/messages/${messageId}/read`, {
                method: 'PUT',
            });

            if (socketRef.current && selectedUser) {
                socketRef.current.emit('message_read', {
                    messageId,
                    recipientId: selectedUser._id,
                    userId: currentUser._id,
                });
            }
        } catch (error) {
            pushToast('Read receipt failed', error.message);
        }
    }

    async function initiateCall(callType) {
        if (!selectedUser || !socketRef.current) {
            pushToast('Call failed', 'Select a user first');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: callType === 'video',
            });

            setLocalStream(stream);
            setRemoteStream(null);
            setCurrentCall({
                callId: null,
                peerUserId: selectedUser._id,
                peerName: selectedUser.name,
                callType,
                isCaller: true,
                status: 'ringing',
            });

            socketRef.current.emit('initiate_call', {
                recipientId: selectedUser._id,
                callType,
                caller: currentUser._id,
                callerName: currentUser.name,
            });
        } catch (error) {
            pushToast('Call failed', error.message);
        }
    }

    async function acceptIncomingCall() {
        if (!incomingCall || !socketRef.current) {
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: incomingCall.callType === 'video',
            });

            setLocalStream(stream);
            setRemoteStream(null);
            setCurrentCall({
                callId: incomingCall.callId || null,
                peerUserId: incomingCall.callerId,
                peerName: incomingCall.callerName,
                callType: incomingCall.callType,
                isCaller: false,
                status: 'accepted',
            });

            socketRef.current.emit('accept_call', {
                callId: incomingCall.callId || null,
                callerId: incomingCall.callerId,
                userId: currentUser._id,
            });

            setIncomingCall(null);
        } catch (error) {
            pushToast('Call failed', error.message);
        }
    }

    function rejectIncomingCall() {
        if (!incomingCall || !socketRef.current) {
            return;
        }

        socketRef.current.emit('reject_call', {
            callId: incomingCall.callId || null,
            callerId: incomingCall.callerId,
            userId: currentUser._id,
        });
        setIncomingCall(null);
    }

    async function createPeerConnection({
        isCaller,
        peerUserId,
        callType,
    }) {
        if (!localStream) {
            return;
        }

        if (peerRef.current) {
            peerRef.current.close();
        }

        const peer = new RTCPeerConnection(ICE_CONFIG);
        peerRef.current = peer;

        localStream.getTracks().forEach((track) => {
            peer.addTrack(track, localStream);
        });

        peer.ontrack = (event) => {
            const stream = event.streams[0];
            setRemoteStream(stream);
        };

        peer.onicecandidate = (event) => {
            if (!event.candidate || !socketRef.current) {
                return;
            }

            if (isCaller) {
                socketRef.current.emit('send_signal', {
                    recipientId: peerUserId,
                    callerId: currentUser._id,
                    signal: { candidate: event.candidate },
                });
            } else {
                socketRef.current.emit('return_signal', {
                    callerId: peerUserId,
                    signal: { candidate: event.candidate },
                });
            }
        };

        if (isCaller) {
            const offer = await peer.createOffer({
                offerToReceiveAudio: true,
                offerToReceiveVideo: callType === 'video',
            });

            await peer.setLocalDescription(offer);

            socketRef.current.emit('send_signal', {
                recipientId: peerUserId,
                callerId: currentUser._id,
                signal: offer,
            });
        }
    }

    async function handleSignal(payload) {
        const signal = payload.signal;
        if (!signal) {
            return;
        }

        if (!peerRef.current) {
            await createPeerConnection({
                isCaller: false,
                peerUserId: payload.callerId || currentCall?.peerUserId,
                callType: currentCall?.callType || 'video',
            });
        }

        const peer = peerRef.current;
        if (!peer) {
            return;
        }

        try {
            if (signal.type === 'offer') {
                await peer.setRemoteDescription(
                    new RTCSessionDescription(signal)
                );

                const answer = await peer.createAnswer();
                await peer.setLocalDescription(answer);

                socketRef.current.emit('return_signal', {
                    callerId: payload.callerId,
                    signal: answer,
                });
            } else if (signal.type === 'answer') {
                await peer.setRemoteDescription(
                    new RTCSessionDescription(signal)
                );
            } else if (signal.candidate) {
                await peer.addIceCandidate(
                    new RTCIceCandidate(signal.candidate)
                );
            }
        } catch (error) {
            pushToast('Call signal error', error.message);
        }
    }

    function teardownCall() {
        if (peerRef.current) {
            peerRef.current.close();
            peerRef.current = null;
        }

        if (localStream) {
            localStream.getTracks().forEach((track) => track.stop());
        }

        setLocalStream(null);
        setRemoteStream(null);
        setIncomingCall(null);
        setCurrentCall(null);
        refreshCalls().catch(() => {});
    }

    function endCall() {
        if (!socketRef.current || !currentCall) {
            teardownCall();
            return;
        }

        socketRef.current.emit('end_call', {
            callId: currentCall.callId,
            callerId: currentUser._id,
            recipientId: currentCall.peerUserId,
        });
        teardownCall();
    }

    function getUnreadCount() {
        return notifications.filter((item) => !item.read).length;
    }

    function renderAuth() {
        return html`
            <div className="auth-shell">
                <div className="auth-card">
                    <h1 className="auth-title">Realtime Chat</h1>
                    <p className="auth-copy">
                        Login with email or phone OTP, then chat in real time.
                    </p>

                    <div className="tab-row">
                        ${['login', 'register', 'otp-request', 'otp-verify'].map((mode) => html`
                            <button
                                key=${mode}
                                className=${`button ${authMode === mode ? '' : 'ghost'}`}
                                onClick=${() => setAuthMode(mode)}
                                type="button"
                            >
                                ${mode === 'otp-request'
                                    ? 'OTP'
                                    : mode === 'otp-verify'
                                        ? 'Verify'
                                        : mode.charAt(0).toUpperCase() + mode.slice(1)}
                            </button>
                        `)}
                    </div>

                    <form className="stack" onSubmit=${submitAuth}>
                        ${(authMode === 'register' || authMode === 'otp-verify') && html`
                            <input
                                placeholder="Name"
                                value=${authForm.name}
                                onInput=${(event) => updateAuthField('name', event.target.value)}
                            />
                        `}
                        ${(authMode === 'login' || authMode === 'register' || authMode === 'otp-verify') && html`
                            <input
                                placeholder="Email"
                                value=${authForm.email}
                                onInput=${(event) => updateAuthField('email', event.target.value)}
                            />
                        `}
                        ${(authMode === 'register' || authMode.startsWith('otp')) && html`
                            <input
                                placeholder="Phone Number"
                                value=${authForm.phone}
                                onInput=${(event) => updateAuthField('phone', event.target.value)}
                            />
                        `}
                        ${(authMode === 'login' || authMode === 'register') && html`
                            <input
                                type="password"
                                placeholder="Password"
                                value=${authForm.password}
                                onInput=${(event) => updateAuthField('password', event.target.value)}
                            />
                        `}
                        ${authMode === 'otp-verify' && html`
                            <input
                                placeholder="Console OTP"
                                value=${authForm.otp}
                                onInput=${(event) => updateAuthField('otp', event.target.value)}
                            />
                        `}
                        <button disabled=${authLoading} type="submit">
                            ${authLoading ? 'Please wait...' : 'Continue'}
                        </button>
                    </form>
                </div>
            </div>
        `;
    }

    function renderSidebar() {
        return html`
            <div className="panel">
                <div>
                    <h2 className="panel-title">Chats</h2>
                    <p className="panel-copy">Select a conversation or start with a user.</p>
                </div>
                <input
                    className="search"
                    placeholder="Search users"
                    value=${search}
                    onInput=${(event) => setSearch(event.target.value)}
                />
                <div className="panel-scroll conversation-list">
                    ${conversations.map((conversation) => {
                        const participant =
                            conversation.otherParticipant ||
                            getOtherParticipant(conversation);

                        return html`
                            <div
                                key=${conversation._id}
                                className=${`conversation-card ${
                                    activeConversation?._id === conversation._id ? 'active' : ''
                                }`}
                                onClick=${() => selectConversation(conversation, participant)}
                            >
                                <div className="row-between">
                                    <div className="row-center">
                                        <div className="avatar">
                                            ${participant?.avatar
                                                ? html`<img src=${participant.avatar} alt=${participant.name} />`
                                                : participant?.name?.slice(0, 1) || '?'}
                                        </div>
                                        <div>
                                            <strong>${participant?.name || 'Unknown user'}</strong>
                                            <div className="muted">
                                                ${conversation.lastMessage?.content || 'No messages yet'}
                                            </div>
                                        </div>
                                    </div>
                                    ${conversation.unreadCount
                                        ? html`<span className="badge">${conversation.unreadCount}</span>`
                                        : null}
                                </div>
                            </div>
                        `;
                    })}
                </div>
                <div>
                    <h3>All Users</h3>
                    <div className="panel-scroll simple-list">
                        ${filteredUsers.map((user) => {
                            const isOnline = onlineUsers.some(
                                (onlineUser) => onlineUser._id === user._id
                            );
                            return html`
                                <div
                                    key=${user._id}
                                    className=${`user-card ${
                                        selectedUser?._id === user._id ? 'active' : ''
                                    }`}
                                    onClick=${() => chooseUser(user)}
                                >
                                    <div className="row-between">
                                        <div>
                                            <strong>${user.name}</strong>
                                            <div className="muted">${user.phone || user.email}</div>
                                        </div>
                                        ${isOnline
                                            ? html`<span className="status-chip">Online</span>`
                                            : html`<span className="muted">Offline</span>`}
                                    </div>
                                </div>
                            `;
                        })}
                    </div>
                </div>
            </div>
        `;
    }

    function renderChatPanel() {
        if (!selectedUser) {
            return html`
                <div className="panel chat-panel">
                    <div className="empty-state">
                        <h2>Select a user</h2>
                        <p>Choose someone from the left to start chatting.</p>
                    </div>
                </div>
            `;
        }

        return html`
            <div className="panel chat-panel">
                <div className="row-between">
                    <div className="row-center">
                        <div className="avatar-lg">
                            ${selectedUser.avatar
                                ? html`<img src=${selectedUser.avatar} alt=${selectedUser.name} />`
                                : selectedUser.name?.slice(0, 1)}
                        </div>
                        <div>
                            <h2 className="panel-title">${selectedUser.name}</h2>
                            <div className="muted">${selectedUser.phone || selectedUser.email}</div>
                        </div>
                    </div>
                    <div className="action-row">
                        <button className="button alt" onClick=${() => initiateCall('audio')}>Audio Call</button>
                        <button className="button" onClick=${() => initiateCall('video')}>Video Call</button>
                    </div>
                </div>
                <div className="message-list">
                    ${messages.length
                        ? messages.map((message) => {
                            const senderId = message.sender?._id || message.sender;
                            const isMe = senderId === currentUser._id;
                            return html`
                                <div key=${message._id} className=${`message-row ${isMe ? 'me' : 'them'}`}>
                                    <div className="bubble">
                                        ${message.replyTo
                                            ? html`
                                                <div className="reply-box">
                                                    Replying to <strong>${message.replyTo.sender?.name || 'Unknown'}</strong>
                                                    <div>${message.replyTo.content || message.replyTo.mediaType}</div>
                                                </div>
                                            `
                                            : null}
                                        <div><strong>${isMe ? 'You' : message.sender?.name || selectedUser.name}</strong></div>
                                        <div>${message.content || ''}</div>
                                        ${message.mediaUrl
                                            ? html`
                                                <div className="muted">
                                                    <a href=${message.mediaUrl} target="_blank" rel="noreferrer">
                                                        Open ${message.mediaType}
                                                    </a>
                                                </div>
                                            `
                                            : null}
                                        <div className="row-between">
                                            <small className="muted">${new Date(message.timestamp).toLocaleTimeString()}</small>
                                            <div className="row-center">
                                                <button className="button ghost" onClick=${() => setReplyTarget(message)}>Reply</button>
                                                ${!isMe && !message.read
                                                    ? html`<button className="button ghost" onClick=${() => markMessageRead(message._id)}>Mark Read</button>`
                                                    : null}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            `;
                        })
                        : html`
                            <div className="empty-state">
                                <h3>No messages yet</h3>
                                <p>Send the first message to ${selectedUser.name}.</p>
                            </div>
                        `}
                </div>
                <div className="compose">
                    ${replyTarget
                        ? html`
                            <div className="reply-banner">
                                <div>
                                    Replying to <strong>${replyTarget.sender?.name || 'message'}</strong>
                                    <div className="muted">${replyTarget.content || replyTarget.mediaType}</div>
                                </div>
                                <button className="button ghost" onClick=${() => setReplyTarget(null)}>Cancel</button>
                            </div>
                        `
                        : null}
                    <textarea
                        className="compose-input"
                        placeholder="Type a message"
                        value=${messageText}
                        onInput=${(event) => setMessageText(event.target.value)}
                    />
                    <div className="compose-row">
                        <label className="file-label">
                            Attach File
                            <input
                                className="file-input"
                                type="file"
                                onChange=${(event) => setMessageFile(event.target.files[0] || null)}
                            />
                        </label>
                        <button className="button ghost" onClick=${() => setMessageText('')}>Clear</button>
                        <button className="button" disabled=${busy} onClick=${sendMessage}>Send</button>
                    </div>
                    ${messageFile ? html`<div className="muted">Attached: ${messageFile.name}</div>` : null}
                </div>
            </div>
        `;
    }

    function renderRightPanel() {
        return html`
            <div className="panel right-panel">
                <div className="row-between">
                    <div>
                        <h2 className="panel-title">You</h2>
                        <p className="panel-copy">Profile, statuses, notifications, and calls.</p>
                    </div>
                    <button className="button danger" onClick=${logout}>Logout</button>
                </div>
                <div className="row-center">
                    <div className="avatar-lg">
                        ${currentUser?.avatar
                            ? html`<img src=${currentUser.avatar} alt=${currentUser.name} />`
                            : currentUser?.name?.slice(0, 1)}
                    </div>
                    <div>
                        <strong>${currentUser?.name}</strong>
                        <div className="muted">${currentUser?.phone || currentUser?.email}</div>
                        <div className="muted">${currentUser?.status || 'Hey there!'}</div>
                    </div>
                </div>
                <div className="mini-grid">
                    <label className="file-label">
                        Change DP
                        <input className="file-input" type="file" accept="image/*" onChange=${(event) => setAvatarFile(event.target.files[0] || null)} />
                    </label>
                    <button className="button alt" onClick=${uploadAvatar}>Save DP</button>
                </div>
                <div>
                    <div className="row-between">
                        <h3>Notifications</h3>
                        <button className="button ghost" onClick=${markAllNotificationsRead}>Mark all read</button>
                    </div>
                    <div className="muted">${getUnreadCount()} unread</div>
                    <div className="panel-scroll simple-list">
                        ${notifications.map((notification) => html`
                            <div key=${notification._id} className="notif-card">
                                <div className="row-between">
                                    <strong>${notification.sender?.name || 'Message'}</strong>
                                    ${notification.read ? html`<span className="muted">Read</span>` : html`<span className="badge">New</span>`}
                                </div>
                                <div className="muted">${notification.preview}</div>
                                ${!notification.read
                                    ? html`<button className="button ghost" onClick=${() => markNotificationRead(notification._id)}>Mark read</button>`
                                    : null}
                            </div>
                        `)}
                    </div>
                </div>
                <div>
                    <h3>Status</h3>
                    <div className="stack">
                        <input
                            placeholder="Status text"
                            value=${statusForm.content}
                            onInput=${(event) => setStatusForm((prev) => ({ ...prev, content: event.target.value }))}
                        />
                        <select
                            value=${statusForm.mediaType}
                            onChange=${(event) => setStatusForm((prev) => ({ ...prev, mediaType: event.target.value }))}
                        >
                            <option value="image">Image</option>
                            <option value="video">Video</option>
                            <option value="text">Text</option>
                        </select>
                        <label className="file-label">
                            Choose Status Media
                            <input className="file-input" type="file" onChange=${(event) => setStatusForm((prev) => ({ ...prev, media: event.target.files[0] || null }))} />
                        </label>
                        <button className="button" disabled=${busy} onClick=${uploadStatus}>Upload Status</button>
                    </div>
                    <div className="panel-scroll status-list">
                        ${statuses.map((status) => html`
                            <div key=${status._id} className="status-card">
                                <div className="row-between">
                                    <strong>${status.userId?.name || 'Unknown'}</strong>
                                    <span className="muted">${new Date(status.createdAt).toLocaleTimeString()}</span>
                                </div>
                                <div>${status.content}</div>
                                ${status.mediaUrl ? html`<div className="muted"><a href=${status.mediaUrl} target="_blank" rel="noreferrer">Open ${status.mediaType}</a></div>` : null}
                                <div className="row-between">
                                    <span className="muted">${status.likes?.length || 0} likes · ${status.viewers?.length || 0} views</span>
                                    <button className="button ghost" onClick=${() => toggleStatusLike(status._id)}>Like</button>
                                </div>
                            </div>
                        `)}
                    </div>
                </div>
                <div>
                    <h3>Call History</h3>
                    <div className="panel-scroll call-list">
                        ${callHistory.map((call) => html`
                            <div key=${call._id} className="call-card">
                                <strong>${(call.caller?._id === currentUser._id ? call.recipient?.name : call.caller?.name) || 'Unknown'}</strong>
                                <div className="muted">${call.callType} · ${call.status} · ${new Date(call.createdAt).toLocaleString()}</div>
                            </div>
                        `)}
                    </div>
                </div>
            </div>
        `;
    }

    function renderCallOverlay() {
        if (!incomingCall && !currentCall) {
            return null;
        }

        if (incomingCall && !currentCall) {
            return html`
                <div className="call-overlay">
                    <div className="call-card-large">
                        <h2>${incomingCall.callerName} is calling</h2>
                        <p>${incomingCall.callType} call</p>
                        <div className="action-row">
                            <button className="button" onClick=${acceptIncomingCall}>Accept</button>
                            <button className="button danger" onClick=${rejectIncomingCall}>Reject</button>
                        </div>
                    </div>
                </div>
            `;
        }

        return html`
            <div className="call-overlay">
                <div className="call-card-large">
                    <div className="row-between">
                        <div>
                            <h2>${currentCall?.peerName || 'Call in progress'}</h2>
                            <p>${currentCall?.callType} · ${currentCall?.status}</p>
                        </div>
                        <button className="button danger" onClick=${endCall}>End Call</button>
                    </div>
                    <div className="video-grid">
                        <div className="video-box">
                            <video ref=${localVideoRef} autoPlay muted playsInline></video>
                        </div>
                        <div className="video-box">
                            <video ref=${remoteVideoRef} autoPlay playsInline></video>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    return html`
        <div>
            ${token && currentUser
                ? html`
                    <div className="app-shell">
                        <div className="topbar">
                            <div className="brand">
                                <h1>Realtime Chat Frontend</h1>
                                <div className="muted">
                                    React UI for your Node.js WhatsApp-style backend
                                </div>
                            </div>
                            <div className="row-center">
                                <span className="status-chip">${onlineUsers.length} online now</span>
                                <a className="button ghost" href="/api-docs" target="_blank" rel="noreferrer">
                                    Swagger
                                </a>
                            </div>
                        </div>
                        <div className="layout">
                            ${renderSidebar()}
                            ${renderChatPanel()}
                            ${renderRightPanel()}
                        </div>
                        ${renderCallOverlay()}
                    </div>
                `
                : renderAuth()}

            <div className="toast-stack">
                ${toasts.map((toast) => html`
                    <div key=${toast.id} className="toast">
                        <strong>${toast.title}</strong>
                        <div>${toast.message}</div>
                    </div>
                `)}
            </div>
        </div>
    `;
}

createRoot(document.getElementById('root')).render(html`<${App} />`);
