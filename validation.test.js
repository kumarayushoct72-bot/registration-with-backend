const assert = require("node:assert/strict");
const test = require("node:test");
const { isValidEmail, normalizeIndianMobile } = require("../lib/validation");

test("validates email format", () => {
    assert.equal(isValidEmail("student@example.com"), true);
    assert.equal(isValidEmail("not-an-email"), false);
    assert.equal(isValidEmail("student@example"), false);
});

test("accepts and normalizes Indian mobile numbers", () => {
    assert.equal(normalizeIndianMobile("9876543210"), "+919876543210");
    assert.equal(normalizeIndianMobile("+91 98765 43210"), "+919876543210");
});

test("rejects non-mobile or non-Indian phone numbers", () => {
    assert.equal(normalizeIndianMobile("1234567890"), null);
    assert.equal(normalizeIndianMobile("+1 202 555 0123"), null);
});
