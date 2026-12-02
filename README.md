# Student registration

## Run locally

1. Install Node.js and MongoDB, or create a MongoDB Atlas database.
2. Copy `.env.example` to `.env` and set `MONGODB_URI` and a random `OTP_SECRET` of at least 32 characters.
3. Run `npm install`, then `npm start`.
4. Open `http://localhost:3000`.

With `NODE_ENV=development` and no SMTP or Twilio settings, the app returns both OTPs on the page so the flow can be tested. For real email delivery, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. For real SMS delivery, create a Twilio account and set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER`. Twilio trial accounts may require verifying the destination number first. Outside development, both delivery services must be configured; OTPs are never returned in API responses.

## API

- `POST /api/otp` with `{ "email": "student@example.com" }` requests a five-minute email OTP.
- `POST /api/otp/phone` with `{ "email": "student@example.com", "phone": "9876543210" }` requests a five-minute SMS OTP for an Indian mobile number.
- `POST /api/registrations` submits the registration fields plus `otp` and `phoneOtp`. Both codes must be valid; the email and phone are marked verified only after successful submission.

OTP codes are hashed in MongoDB, expire after five minutes, are consumed after one successful submission, and allow at most five incorrect attempts. Email and Indian mobile numbers are format-validated on the server. Phone validation checks format and SMS control; email and phone must both be verified. The server serves only the page, stylesheet, client script, next page, and its video rather than exposing the workspace directory.
