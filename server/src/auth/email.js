const nodemailer = require("nodemailer");
const { config } = require("../config");

let transporter = null;

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  if (!config.gmailUser || !config.gmailAppPassword) {
    return null;
  }

  transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: config.gmailUser,
      pass: config.gmailAppPassword
    }
  });

  return transporter;
}

async function sendVerificationCode(email, code) {
  const mailer = getTransporter();
  if (!mailer) {
    console.warn("Gmail credentials not set; logging verification code instead.");
    console.log(`Verification code for ${email}: ${code}`);
    return;
  }

  await mailer.sendMail({
    from: `UniTea <${config.gmailUser}>`,
    to: email,
    subject: "UniTea verification code",
    text: `Your UniTea verification code is ${code}. It expires in ${config.verificationCodeTtlMinutes} minutes.`
  });
}

module.exports = { sendVerificationCode };
