const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
    module.exports = null;
} else {
    try {
        const { createClient } = require('redis');

        const redisClient = createClient({
            url: redisUrl,
        });

        redisClient.on('error', (error) => {
            console.error('Redis Client Error:', error.message);
        });

        redisClient.connect().catch((error) => {
            console.error('Redis Connection Error:', error.message);
        });

        module.exports = redisClient;
    } catch (error) {
        console.error('Redis disabled:', error.message);
        module.exports = null;
    }
}
