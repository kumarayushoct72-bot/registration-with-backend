const form = document.getElementById("registration-form");
const sendEmailOtpButton = document.getElementById("send-email-otp");
const sendPhoneOtpButton = document.getElementById("send-phone-otp");
const emailInput = document.getElementById("email");
const phoneInput = document.getElementById("phone");
const otpInput = document.getElementById("otp");
const phoneOtpInput = document.getElementById("phone-otp");
const emailOtpMessage = document.getElementById("email-otp-message");
const phoneOtpMessage = document.getElementById("phone-otp-message");
const formMessage = document.getElementById("form-message");

function showMessage(element, message, type) {
    element.textContent = message;
    const messageClass = element.classList.contains("otp-message") ? "otp-message" : "form-message";
    element.className = `${messageClass} ${type}`;
}

async function postJson(url, payload) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) {
        throw new Error(result.error || "The request could not be completed.");
    }
    return result;
}

async function requestOtp(button, input, message, url, payload, defaultLabel) {
    if (!emailInput.reportValidity()) {
        emailInput.focus();
        return;
    }

    button.disabled = true;
    try {
        const result = await postJson(url, payload);
        input.value = "";
        showMessage(
            message,
            result.developmentCode
                ? `${result.message} Code: ${result.developmentCode}`
                : result.message,
            "success"
        );
        button.textContent = defaultLabel;
        button.disabled = false;
    } catch (error) {
        button.disabled = false;
        showMessage(message, error.message, "error");
    }
}

sendEmailOtpButton.addEventListener("click", () => requestOtp(
    sendEmailOtpButton,
    otpInput,
    emailOtpMessage,
    "/api/otp",
    { email: emailInput.value },
    "Resend Email OTP"
));

sendPhoneOtpButton.addEventListener("click", () => requestOtp(
    sendPhoneOtpButton,
    phoneOtpInput,
    phoneOtpMessage,
    "/api/otp/phone",
    { email: emailInput.value, phone: phoneInput.value },
    "Resend SMS OTP"
));

otpInput.addEventListener("input", () => {
    otpInput.value = otpInput.value.replace(/\D/g, "").slice(0, 6);
});

phoneOtpInput.addEventListener("input", () => {
    phoneOtpInput.value = phoneOtpInput.value.replace(/\D/g, "").slice(0, 6);
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = true;
    showMessage(formMessage, "Submitting registration...", "pending");

    const values = Object.fromEntries(new FormData(form).entries());
    try {
        await postJson("/api/registrations", values);
        window.location.assign("/next.html");
    } catch (error) {
        showMessage(formMessage, error.message, "error");
    } finally {
        submitButton.disabled = false;
    }
});
