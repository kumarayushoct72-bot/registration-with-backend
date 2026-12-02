const mongoose = require("mongoose");

const registrationSchema = new mongoose.Schema(
    {
        firstName: { type: String, required: true, trim: true, maxlength: 80 },
        middleName: { type: String, trim: true, maxlength: 80, default: "" },
        lastName: { type: String, required: true, trim: true, maxlength: 80 },
        dateOfBirth: { type: Date, required: true },
        studentId: { type: String, required: true, trim: true, maxlength: 40, unique: true },
        streetAddress: { type: String, required: true, trim: true, maxlength: 200 },
        city: { type: String, trim: true, maxlength: 80, default: "" },
        state: { type: String, trim: true, maxlength: 80, default: "" },
        zipCode: { type: String, trim: true, maxlength: 20, default: "" },
        email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
        phone: { type: String, required: true, trim: true, maxlength: 24 },
        instagramUsername: { type: String, required: true, trim: true, maxlength: 30 },
        flag: { type: String, required: true, enum: ["red", "green"] },
        relationshipStatus: {
            type: String,
            required: true,
            enum: ["single", "student", "faculty", "alumni"]
        },
        emailVerifiedAt: { type: Date, required: true },
        phoneVerifiedAt: { type: Date, required: true }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Registration", registrationSchema);
