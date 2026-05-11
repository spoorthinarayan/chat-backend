const mongoose = require('mongoose');

const connectDB = async () => {
    const primaryUri = process.env.MONGODB_URI;
    const fallbackUri =
        process.env.LOCAL_MONGODB_URI ||
        'mongodb://127.0.0.1:27017/whatsapp_db';

    try {
        const conn = await mongoose.connect(primaryUri);

        console.log(
            `MongoDB Connected: ${conn.connection.host}`
        );

        return conn;
    } catch (error) {
        console.error(
            `MongoDB Connection Error: ${error.message}`
        );

        const shouldTryFallback =
            primaryUri &&
            primaryUri !== fallbackUri;

        if (!shouldTryFallback) {
            process.exit(1);
        }

        try {
            console.log(
                `Trying local MongoDB fallback: ${fallbackUri}`
            );

            const fallbackConn = await mongoose.connect(
                fallbackUri
            );

            console.log(
                `MongoDB Fallback Connected: ${fallbackConn.connection.host}`
            );

            return fallbackConn;
        } catch (fallbackError) {
            console.error(
                `MongoDB Fallback Error: ${fallbackError.message}`
            );

            process.exit(1);
        }
    }
};

module.exports = connectDB;
