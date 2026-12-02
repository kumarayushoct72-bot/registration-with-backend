const { parsePhoneNumberFromString } = require("libphonenumber-js/max");
const validator = require("validator");

function isValidEmail(email) {
    return typeof email === "string" &&
        validator.isEmail(email, { allow_utf8_local_part: false, require_tld: true });
}

function normalizeIndianMobile(phone) {
    if (typeof phone !== "string") {
        return null;
    }
    const parsedPhone = parsePhoneNumberFromString(phone, "IN");
    if (!parsedPhone || parsedPhone.country !== "IN" ||
        !parsedPhone.isValid() || parsedPhone.getType() !== "MOBILE") {
        return null;
    }
    return parsedPhone.number;
}

module.exports = { isValidEmail, normalizeIndianMobile };
