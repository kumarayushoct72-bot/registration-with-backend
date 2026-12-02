const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    emailCodeHash: { type: String },
    emailExpiresAt: { type: Date },
    emailAttempts: { type: Number, default: 0 },
    phoneCodeHash: { type: String },
    phoneExpiresAt: { type: Date },
    phoneAttempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, expires: 0 }
});

module.exports = mongoose.model("Otp", otpSchema);
