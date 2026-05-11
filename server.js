require('dotenv').config();

const express = require('express');
const http = require('http');
const path = require('path');
const socketIo = require('socket.io');
const cors = require('cors');

const connectDB = require('./config/database');
const socketHandler = require('./socket/socketHandler');

// Import routes
const authRoutes = require('./routes/auth');
const callRoutes = require('./routes/calls');
const conversationRoutes = require('./routes/conversations');
const messageRoutes = require('./routes/messages');
const notificationRoutes = require('./routes/notifications');
const userRoutes = require('./routes/users');
const statusRoutes = require('./routes/status');

// Initialize app
const app = express();
const server = http.createServer(app);

// Connect Database
connectDB();

// Socket.io initialization
const io = socketIo(server, {
    cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST'],
        credentials: true,
    },
});

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
    if (req.path !== '/') {
        next();
        return;
    }

    res.sendFile(
        path.join(__dirname, 'public', 'test-client.html')
    );
});

app.get('/', (req, res) => {
    res.send('🚀 WhatsApp Chat Backend Running');
});


app.get('/test-client', (req, res) => {
    res.sendFile(
        path.join(__dirname, 'public', 'test-client.html')
    );
});

app.get('/react-chat', (req, res) => {
    res.sendFile(
        path.join(__dirname, 'public', 'chat-app.html')
    );
});

app.get('/api-docs', (req, res) => {
    res.sendFile(
        path.join(__dirname, 'public', 'swagger.html')
    );
});

app.get('/openapi.json', (req, res) => {
    res.sendFile(
        path.join(__dirname, 'public', 'openapi.json')
    );
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/status', statusRoutes);

// Socket handling
socketHandler(io);

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err);

    res.status(500).json({
        success: false,
        message: 'Server Error',
    });
});

// Start server
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════╗
║  🚀 Server running on port ${PORT}       ║
║  📨 WebSocket enabled              ║
║  🔗 Press Ctrl+C to stop           ║
╚════════════════════════════════════╝
`);
});
