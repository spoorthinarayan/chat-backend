const User = require('../models/User');
const Otp = require('../models/Otp');
const jwt = require('jsonwebtoken');

// Generate JWT Token
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE,
    });
};

const generateOtp = () =>
    Math.floor(100000 + Math.random() * 900000).toString();

// @desc   Register user
// @route  POST /api/auth/register
// @access Public
exports.register = async (req, res) => {
    try {
        const { name, email, password, phone } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please provide all required fields',
            });
        }

        // Check if user already exists
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({
                success: false,
                message: 'Email already in use',
            });
        }

        // Create user
        user = await User.create({
            name,
            email,
            password,
            phone,
        });

        // Generate token
        const token = generateToken(user._id);

        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                avatar: user.avatar,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Login user
// @route  POST /api/auth/login
// @access Public
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please provide email and password',
            });
        }

        const user = await User.findOne({ email }).select('+password');

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials',
            });
        }

        const isMatch = await user.matchPassword(password);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials',
            });
        }

        const token = generateToken(user._id);

        res.status(200).json({
            success: true,
            message: 'Logged in successfully',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                avatar: user.avatar,
                status: user.status,
                isOnline: user.isOnline,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Get current logged in user
// @route  GET /api/auth/me
// @access Private
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        res.status(200).json({
            success: true,
            user,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Logout user
// @route  POST /api/auth/logout
// @access Private
exports.logout = async (req, res) => {
    try {
        res.status(200).json({
            success: true,
            message: 'Logged out successfully',
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Request OTP for phone login
// @route  POST /api/auth/request-otp
// @access Public
exports.requestOtp = async (req, res) => {
    try {
        const { phone } = req.body;

        if (!phone) {
            return res.status(400).json({
                success: false,
                message: 'Please provide phone number',
            });
        }

        const otp = generateOtp();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        await Otp.findOneAndUpdate(
            { phone },
            {
                phone,
                otp,
                expiresAt,
                attempts: 0,
            },
            {
                upsert: true,
                new: true,
                setDefaultsOnInsert: true,
            }
        );

        console.log(`OTP for ${phone}: ${otp}`);

        res.status(200).json({
            success: true,
            message: 'OTP generated successfully. Check server console.',
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// @desc   Verify OTP and login/register by phone
// @route  POST /api/auth/verify-otp
// @access Public
exports.verifyOtp = async (req, res) => {
    try {
        const {
            phone,
            otp,
            name,
            email,
        } = req.body;

        if (!phone || !otp) {
            return res.status(400).json({
                success: false,
                message: 'Please provide phone number and otp',
            });
        }

        const otpRecord = await Otp.findOne({ phone });

        if (!otpRecord) {
            return res.status(404).json({
                success: false,
                message: 'OTP not found for this phone number',
            });
        }

        if (otpRecord.expiresAt < new Date()) {
            await Otp.deleteOne({ _id: otpRecord._id });

            return res.status(400).json({
                success: false,
                message: 'OTP expired. Request a new one.',
            });
        }

        if (otpRecord.otp !== otp) {
            otpRecord.attempts += 1;
            await otpRecord.save();

            return res.status(400).json({
                success: false,
                message: 'Invalid OTP',
            });
        }

        let user = await User.findOne({ phone });

        if (!user) {
            if (!name) {
                return res.status(400).json({
                    success: false,
                    message: 'Name is required for new phone signup',
                });
            }

            const fallbackEmail =
                email || `${phone.replace(/\D/g, '')}@phone.local`;

            user = await User.create({
                name,
                email: fallbackEmail,
                phone,
                password: `${phone}-${Date.now()}-otp`,
                phoneVerified: true,
            });
        } else {
            user.phoneVerified = true;
            await user.save();
        }

        await Otp.deleteOne({ _id: otpRecord._id });

        const token = generateToken(user._id);

        res.status(200).json({
            success: true,
            message: 'Phone login successful',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                avatar: user.avatar,
                phoneVerified: user.phoneVerified,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
