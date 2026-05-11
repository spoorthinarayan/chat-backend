const swaggerJsdoc = require('swagger-jsdoc');

const options = {
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'WhatsApp Chat Backend API',
            version: '1.0.0',
            description: 'Real-time chat backend documentation',
        },
        servers: [
            {
                url: process.env.APP_URL || 'http://localhost:5000',
            },
            {
                url: 'https://chat-backend-e4s8.onrender.com',
            },
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                },
            },
        },
        security: [
            {
                bearerAuth: [],
            },
        ],
    },
    apis: ['./routes/*.js'],
};

module.exports = swaggerJsdoc(options);
