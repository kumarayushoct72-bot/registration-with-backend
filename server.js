require("dotenv").config();

const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const twilio = require("twilio");
const Otp = require("./models/Otp");
const Registration = require("./models/Registration");
const { isValidEmail, normalizeIndianMobile } = require("./lib/validation");

const app = express();
const port = Number(process.env.PORT) || 3000;
const otpLifetimeMs = 5 * 60 * 1000;

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            imgSrc: ["'self'", "data:", "https:"]
        }
    }
}));
app.use(express.json({ limit: "10kb" }));

const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "OTP request limit reached. Try again in 15 minutes." }
});

const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many registration attempts. Please try again later." }
});

function hashOtp(channel, recipient, code) {
    return crypto
        .createHmac("sha256", process.env.OTP_SECRET)
        .update(`${channel}:${recipient}:${code}`)
        .digest("hex");
}

function hashesMatch(storedHash, submittedHash) {
    if (typeof storedHash !== "string" ||
        !/^[a-f0-9]{64}$/i.test(storedHash) ||
        !/^[a-f0-9]{64}$/i.test(submittedHash)) {
        return false;
    }
    return crypto.timingSafeEqual(
        Buffer.from(storedHash, "hex"),
        Buffer.from(submittedHash, "hex")
    );
}

function getEmailTransport() {
    const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
    if (!SMTP_HOST) {
        return null;
    }
    if (!SMTP_USER || !SMTP_PASS || !process.env.SMTP_FROM) {
        throw new Error("SMTP_HOST requires SMTP_USER, SMTP_PASS, and SMTP_FROM.");
    }

    return nodemailer.createTransport({
        host: SMTP_HOST,
        port: Number(SMTP_PORT) || 587,
        secure: SMTP_SECURE === "true",
        auth: { user: SMTP_USER, pass: SMTP_PASS }
    });
}

function getSmsClient() {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;
    if (!TWILIO_ACCOUNT_SID && !TWILIO_AUTH_TOKEN && !TWILIO_PHONE_NUMBER) {
        return null;
    }
    if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
        throw new Error("Twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER.");
    }
    return twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
}

function normalizeRegistration(body) {
    body = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    const fields = [
        "firstName", "middleName", "lastName", "dateOfBirth", "studentId",
        "streetAddress", "city", "state", "zipCode", "email", "phone",
        "instagramUsername", "flag", "relationshipStatus"
    ];
    const registration = {};
    for (const field of fields) {
        registration[field] = typeof body[field] === "string" ? body[field].trim() : "";
    }

    registration.email = registration.email.toLowerCase();
    registration.instagramUsername = registration.instagramUsername.replace(/^@/, "");
    const maxLengths = {
        firstName: 80,
        middleName: 80,
        lastName: 80,
        studentId: 40,
        streetAddress: 200,
        city: 80,
        state: 80,
        zipCode: 20,
        email: 254,
        phone: 24,
        instagramUsername: 30
    };
    if (Object.entries(maxLengths).some(([field, maximum]) => registration[field].length > maximum)) {
        return { error: "One or more fields exceed the allowed length." };
    }
    if (!isValidEmail(registration.email)) {
        return { error: "Enter a valid email address." };
    }
    const normalizedPhone = normalizeIndianMobile(registration.phone);
    if (!normalizedPhone) {
        return { error: "Enter a valid Indian mobile number (10 digits or +91 followed by 10 digits)." };
    }
    registration.phone = normalizedPhone;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(registration.dateOfBirth)) {
        return { error: "Enter a valid date of birth." };
    }
    registration.dateOfBirth = new Date(`${registration.dateOfBirth}T00:00:00.000Z`);
    if (Number.isNaN(registration.dateOfBirth.getTime()) ||
        registration.dateOfBirth.toISOString().slice(0, 10) !== body.dateOfBirth.trim() ||
        registration.dateOfBirth > new Date()) {
        return { error: "Enter a valid date of birth." };
    }

    const requiredFields = [
        "firstName", "lastName", "studentId", "streetAddress", "phone",
        "instagramUsername", "flag", "relationshipStatus"
    ];
    if (requiredFields.some((field) => !registration[field])) {
        return { error: "Please complete all required fields." };
    }
    if (!["red", "green"].includes(registration.flag) ||
        !["single", "student", "faculty", "alumni"].includes(registration.relationshipStatus)) {
        return { error: "Choose valid form options." };
    }
    return { registration };
}

app.get("/", (_request, response) => {
    response.sendFile(path.join(__dirname, "index.html"));
});

app.get("/style.css", (_request, response) => {
    response.sendFile(path.join(__dirname, "style.css"));
});

app.get("/app.js", (_request, response) => {
    response.sendFile(path.join(__dirname, "app.js"));
});

app.get("/next.html", (_request, response) => {
    response.sendFile(path.join(__dirname, "next.html"));
});

app.get("/the-clapping-dog-trending-shorts-viral-memes-dog-clappingdog-samsung-smallcreator-subscribe.mp4", (_request, response) => {
    response.sendFile(path.join(__dirname, "the-clapping-dog-trending-shorts-viral-memes-dog-clappingdog-samsung-smallcreator-subscribe.mp4"));
});

app.post("/api/otp", otpLimiter, async (request, response, next) => {
    try {
        const body = request.body && typeof request.body === "object" ? request.body : {};
        const email = typeof body.email === "string"
            ? body.email.trim().toLowerCase()
            : "";
        if (!isValidEmail(email)) {
            return response.status(400).json({ error: "Enter a valid email address." });
        }

        const transport = getEmailTransport();
        if (!transport && process.env.NODE_ENV !== "development") {
            return response.status(503).json({ error: "Email delivery is not configured." });
        }

        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = hashOtp("email", email, code);
        const expiresAt = new Date(Date.now() + otpLifetimeMs);
        await Otp.findOneAndUpdate(
            { email },
            {
                $set: { emailCodeHash: codeHash, emailExpiresAt: expiresAt, emailAttempts: 0 },
                $setOnInsert: { email },
                $max: { expiresAt }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        if (transport) {
            try {
                await transport.sendMail({
                    from: process.env.SMTP_FROM,
                    to: email,
                    subject: "Your registration verification code",
                    text: `Your verification code is ${code}. It expires in 5 minutes.`
                });
            } catch (error) {
                await Otp.updateOne(
                    { email, emailCodeHash: codeHash },
                    { $unset: { emailCodeHash: "", emailExpiresAt: "" } }
                );
                throw error;
            }
            return response.json({ message: "Verification code sent to your email." });
        }

        return response.json({
            message: "Development mode: use this code to verify your email.",
            developmentCode: code
        });
    } catch (error) {
        next(error);
    }
});

app.post("/api/otp/phone", otpLimiter, async (request, response, next) => {
    try {
        const body = request.body && typeof request.body === "object" ? request.body : {};
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const phone = typeof body.phone === "string" ? normalizeIndianMobile(body.phone.trim()) : null;
        if (!isValidEmail(email)) {
            return response.status(400).json({ error: "Enter a valid email address first." });
        }
        if (!phone) {
            return response.status(400).json({ error: "Enter a valid Indian mobile number (10 digits or +91 followed by 10 digits)." });
        }

        const smsClient = getSmsClient();
        if (!smsClient && process.env.NODE_ENV !== "development") {
            return response.status(503).json({ error: "SMS delivery is not configured." });
        }

        const code = String(crypto.randomInt(100000, 1000000));
        const codeHash = hashOtp("phone", phone, code);
        const expiresAt = new Date(Date.now() + otpLifetimeMs);
        await Otp.findOneAndUpdate(
            { email },
            {
                $set: { phone, phoneCodeHash: codeHash, phoneExpiresAt: expiresAt, phoneAttempts: 0 },
                $setOnInsert: { email },
                $max: { expiresAt }
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        if (smsClient) {
            try {
                await smsClient.messages.create({
                    body: `Your registration verification code is ${code}. It expires in 5 minutes.`,
                    from: process.env.TWILIO_PHONE_NUMBER,
                    to: phone
                });
            } catch (error) {
                await Otp.updateOne(
                    { email, phone, phoneCodeHash: codeHash },
                    { $unset: { phoneCodeHash: "", phoneExpiresAt: "" } }
                );
                throw error;
            }
            return response.json({ message: "Verification code sent by SMS." });
        }

        return response.json({
            message: "Development mode: use this SMS verification code.",
            developmentCode: code
        });
    } catch (error) {
        next(error);
    }
});

app.post("/api/registrations", registrationLimiter, async (request, response, next) => {
    try {
        const { registration, error } = normalizeRegistration(request.body);
        if (error) {
            return response.status(400).json({ error });
        }
        const body = request.body && typeof request.body === "object" ? request.body : {};
        if (typeof body.otp !== "string" || !/^\d{6}$/.test(body.otp) ||
            typeof body.phoneOtp !== "string" || !/^\d{6}$/.test(body.phoneOtp)) {
            return response.status(400).json({ error: "Enter both 6-digit email and SMS verification codes." });
        }

        const now = new Date();
        const otpRecord = await Otp.findOne({ email: registration.email, phone: registration.phone });
        if (!otpRecord || !otpRecord.emailCodeHash || !otpRecord.phoneCodeHash ||
            !otpRecord.emailExpiresAt || !otpRecord.phoneExpiresAt ||
            otpRecord.emailExpiresAt <= now || otpRecord.phoneExpiresAt <= now) {
            return response.status(400).json({ error: "One or both verification codes are missing or expired. Request new codes." });
        }
        if (otpRecord.emailAttempts >= 5 || otpRecord.phoneAttempts >= 5) {
            return response.status(400).json({ error: "Too many incorrect code attempts. Request new codes." });
        }

        const emailCodeHash = hashOtp("email", registration.email, body.otp);
        const phoneCodeHash = hashOtp("phone", registration.phone, body.phoneOtp);
        const emailMatches = hashesMatch(otpRecord.emailCodeHash, emailCodeHash);
        const phoneMatches = hashesMatch(otpRecord.phoneCodeHash, phoneCodeHash);
        if (!emailMatches || !phoneMatches) {
            const increments = {};
            if (!emailMatches) {
                increments.emailAttempts = 1;
            }
            if (!phoneMatches) {
                increments.phoneAttempts = 1;
            }
            await Otp.updateOne({ _id: otpRecord._id }, { $inc: increments });
            return response.status(400).json({ error: "One or both verification codes are incorrect." });
        }

        const consumedOtp = await Otp.findOneAndDelete({
            _id: otpRecord._id,
            emailCodeHash,
            phoneCodeHash,
            emailExpiresAt: { $gt: now },
            phoneExpiresAt: { $gt: now },
            emailAttempts: { $lt: 5 },
            phoneAttempts: { $lt: 5 }
        });
        if (!consumedOtp) {
            return response.status(400).json({ error: "The verification codes have expired or were already used." });
        }

        registration.emailVerifiedAt = new Date();
        registration.phoneVerifiedAt = new Date();
        const savedRegistration = await Registration.create(registration);
        return response.status(201).json({
            message: "Registration completed successfully.",
            registrationId: savedRegistration.id
        });
    } catch (error) {
        if (error.code === 11000) {
            const duplicateField = Object.keys(error.keyPattern || {})[0];
            const label = duplicateField === "studentId" ? "Student ID" : "Email address";
            return response.status(409).json({ error: `${label} is already registered.` });
        }
        if (error.name === "ValidationError" || error.name === "CastError") {
            return response.status(400).json({ error: "Please check the submitted registration details." });
        }
        next(error);
    }
});

app.use((request, response) => {
    response.status(404).json({ error: "Not found." });
});

app.use((error, _request, response, _next) => {
    console.error(error);
    if (error.type === "entity.parse.failed") {
        return response.status(400).json({ error: "Request body must contain valid JSON." });
    }
    if (error.type === "entity.too.large") {
        return response.status(413).json({ error: "Request body is too large." });
    }
    response.status(500).json({ error: "An unexpected server error occurred." });
});

async function start() {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is required. Copy .env.example to .env and configure it.");
    }
    if (!process.env.OTP_SECRET || process.env.OTP_SECRET.length < 32) {
        throw new Error("OTP_SECRET must be set to a random value at least 32 characters long.");
    }
    getEmailTransport();
    getSmsClient();
    await mongoose.connect(process.env.MONGODB_URI);
    app.listen(port, () => {
        console.log(`Registration app listening at http://localhost:${port}`);
    });
}

start().catch((error) => {
    console.error("Could not start the registration app:", error.message);
    process.exitCode = 1;
});
