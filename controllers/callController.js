const Call = require('../models/Call');

// @desc   Get call history for current user
// @route  GET /api/calls
// @access Private
exports.getCallHistory = async (req, res) => {
    try {
        const calls = await Call.find({
            $or: [
                { caller: req.user.id },
                { recipient: req.user.id },
            ],
        })
            .populate('caller', 'name email phone avatar')
            .populate('recipient', 'name email phone avatar')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: calls.length,
            data: calls,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
