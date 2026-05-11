const jwt = require('jsonwebtoken');

const protect = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const xAuthToken = req.headers['x-auth-token'];
    let token = null;

    if (typeof authHeader === 'string' && authHeader.trim()) {
        const normalizedHeader = authHeader.trim();
        const bearerMatch = normalizedHeader.match(/^Bearer\s+(.+)$/i);

        token = bearerMatch
            ? bearerMatch[1].trim()
            : normalizedHeader;
    } else if (typeof xAuthToken === 'string' && xAuthToken.trim()) {
        token = xAuthToken.trim();
    }

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Authorization token missing',
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message:
                error.name === 'TokenExpiredError'
                    ? 'Authorization token expired'
                    : 'Authorization token invalid',
        });
    }
};

module.exports = { protect };
