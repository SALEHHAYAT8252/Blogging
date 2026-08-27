import nodemailer from "nodemailer";

// Initialize email transporter
const getTransporter = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    console.warn("⚠️ EMAIL_USER or EMAIL_PASS is not set in .env. Emails will not be dispatched via SMTP.");
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: user,
      pass: pass,
    },
  });
};

/**
 * Send password reset OTP email
 * @param {Object} options
 * @param {string} options.to - Recipient email
 * @param {string} options.username - Recipient username / name
 * @param {string} options.otp - 6-digit OTP string
 */
export const sendOtpEmail = async ({ to, username, otp }) => {
  const senderEmail = process.env.EMAIL_FROM || `Blogify <${process.env.EMAIL_USER || "noreply@blogify.local"}>`;

  // Always log OTP in console for developer ease
  console.log(`\n========================================`);
  console.log(`🔑 PASSWORD RESET OTP for ${to}: [ ${otp} ] (Valid 10 mins)`);
  console.log(`========================================\n`);

  const htmlContent = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Your Blogify Password</title>
  </head>
  <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b;">
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.06); border: 1px solid #e2e8f0;">
      <!-- Header Gradient -->
      <tr>
        <td style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #d946ef 100%); padding: 32px 30px; text-align: center;">
          <h1 style="margin: 0; color: #ffffff; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">
            Blog<span style="opacity: 0.85;">ify</span>
          </h1>
          <p style="margin: 6px 0 0; color: rgba(255, 255, 255, 0.9); font-size: 14px; font-weight: 500;">
            Account Security & Verification
          </p>
        </td>
      </tr>

      <!-- Body Content -->
      <tr>
        <td style="padding: 36px 32px 28px;">
          <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
            Password Reset Request
          </h2>
          <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: #475569;">
            Hello <strong>${username || "there"}</strong>,<br>
            We received a request to reset the password for your Blogify account. Use the 6-digit verification code below to proceed:
          </p>

          <!-- OTP Badge Box -->
          <div style="background: #f1f5f9; border: 2px dashed #cbd5e1; border-radius: 12px; padding: 22px 16px; text-align: center; margin: 24px 0;">
            <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #4f46e5; font-family: monospace;">
              ${otp}
            </span>
            <div style="margin-top: 8px; font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">
              ⏱ Expires in 10 minutes
            </div>
          </div>

          <p style="margin: 0 0 16px; font-size: 13.5px; line-height: 1.6; color: #64748b;">
            If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged and your account is secure.
          </p>
        </td>
      </tr>

      <!-- Footer -->
      <tr>
        <td style="padding: 20px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center; font-size: 12px; color: #94a3b8;">
          © ${new Date().getFullYear()} Blogify Inc. All rights reserved.<br>
          This is an automated security message. Please do not reply directly to this email.
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  const textContent = `
Hello ${username || "there"},

We received a request to reset your Blogify account password.
Your 6-digit verification OTP code is: ${otp}

This code will expire in 10 minutes.
If you did not request this, please ignore this email.

— The Blogify Team
  `.trim();

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: senderEmail,
      to,
      subject: `[Blogify] ${otp} is your verification code`,
      text: textContent,
      html: htmlContent,
    });
    console.log(`✅ OTP email successfully delivered to ${to} (Message ID: ${info.messageId})`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`❌ Failed to deliver OTP email via SMTP to ${to}:`, error.message);
    // Even if SMTP fails (e.g. network issue), the developer can still see the OTP in the terminal
    return { success: false, error: error.message };
  }
};
