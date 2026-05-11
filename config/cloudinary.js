const { v2: cloudinary } = require('cloudinary');

const {
    CLOUDINARY_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,
} = process.env;

if (
    CLOUDINARY_NAME &&
    CLOUDINARY_API_KEY &&
    CLOUDINARY_API_SECRET
) {
    cloudinary.config({
        cloud_name: CLOUDINARY_NAME,
        api_key: CLOUDINARY_API_KEY,
        api_secret: CLOUDINARY_API_SECRET,
    });

    module.exports = cloudinary;
} else {
    module.exports = null;
}
