const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendQuotationEmail = async ({ to, subject, text, pdfBuffer, filename }) => {
  const mailOptions = {
    from: `"${process.env.COMPANY_NAME || "Company"}" <${process.env.EMAIL_USER}>`,
    to,
    subject: subject || "Quotation from Company",
    text: text || `Dear Client,\n\nPlease find attached the quotation for your requested services.\n\nRegards,\n${process.env.COMPANY_NAME || "Company"}`,
    attachments: pdfBuffer
      ? [{ filename: filename || "quotation.pdf", content: pdfBuffer, encoding: "base64" }]
      : [],
  };

  return transporter.sendMail(mailOptions);
};

const sendInvoiceEmail = async ({ to, subject, text, pdfBuffer, filename }) => {
  const mailOptions = {
    from: `"${process.env.COMPANY_NAME || "Company"}" <${process.env.EMAIL_USER}>`,
    to,
    subject: subject || "Invoice from Company",
    text: text || `Dear Client,\n\nPlease find attached the invoice for your reference.\n\nRegards,\n${process.env.COMPANY_NAME || "Company"}`,
    attachments: pdfBuffer
      ? [{ filename: filename || "invoice.pdf", content: pdfBuffer, encoding: "base64" }]
      : [],
  };

  return transporter.sendMail(mailOptions);
};

const sendPasswordResetEmail = async ({ to, name, resetUrl }) => {
  const mailOptions = {
    from: `"${process.env.COMPANY_NAME || "HRMS"}" <${process.env.EMAIL_USER}>`,
    to,
    subject: "Password Reset Request — Action Required",
    html: `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08);">
        <div style="background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%); padding: 32px 40px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.3px;">Password Reset</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0; font-size: 14px;">${process.env.COMPANY_NAME || "HRMS"}</p>
        </div>
        <div style="padding: 36px 40px;">
          <p style="color: #1e293b; font-size: 16px; margin: 0 0 8px;">Hi <strong>${name || "there"}</strong>,</p>
          <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
            We received a request to reset your HRMS account password. Click the button below to set a new password.
          </p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${resetUrl}" style="display: inline-block; background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-size: 15px; font-weight: 600; letter-spacing: 0.2px;">Reset My Password &rarr;</a>
          </div>
          <div style="background: #fef9c3; border: 1px solid #fde047; border-radius: 8px; padding: 12px 16px; margin: 24px 0 0;">
            <p style="color: #78350f; font-size: 13px; margin: 0;">⏰ This link expires in <strong>15 minutes</strong>. If you didn't request this, you can safely ignore this email.</p>
          </div>
        </div>
        <div style="background: #f8fafc; padding: 20px 40px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="color: #94a3b8; font-size: 12px; margin: 0;">&copy; ${new Date().getFullYear()} ${process.env.COMPANY_NAME || "HRMS"} &mdash; This is an automated email, please do not reply.</p>
        </div>
      </div>
    `,
  };
  return transporter.sendMail(mailOptions);
};

const sendNewsFeedEmail = async ({ recipients, title, content, authorName }) => {
  if (!recipients || recipients.length === 0) return null;

  const companyName = process.env.COMPANY_NAME || "Briskode Technology";
  const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
  const postUrl = `${clientUrl}/announcements`;

  const formattedContent = String(content || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n\n+/g, "</p><p style='margin: 14px 0; color: #334155; line-height: 1.7; font-size: 15px;'>")
    .replace(/\n/g, "<br/>");

  const mailOptions = {
    from: `"${companyName}" <${process.env.EMAIL_USER}>`,
    to: process.env.EMAIL_USER,
    bcc: recipients,
    subject: `Announcement: ${title}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
      </head>
      <body style="margin: 0; padding: 24px 12px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
        <table align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);">
          
          <!-- Top Accent Bar -->
          <tr>
            <td style="height: 4px; background-color: #0f172a;"></td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 24px 32px 20px; border-bottom: 1px solid #edf2f7;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <span style="font-size: 16px; font-weight: 700; color: #0f172a; letter-spacing: -0.2px;">${companyName}</span>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    <span style="display: inline-block; padding: 3px 9px; background-color: #f1f5f9; border-radius: 6px; font-size: 11px; font-weight: 600; color: #475569; letter-spacing: 0.3px;">Company Update</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <!-- Title -->
              <h1 style="margin: 0 0 8px 0; font-size: 21px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.3px;">
                ${title}
              </h1>

              <!-- Meta info -->
              <p style="margin: 0 0 24px 0; font-size: 13px; color: #64748b; line-height: 1.4;">
                Posted by <strong style="color: #334155;">${authorName || "Management"}</strong> &bull; ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </p>

              <!-- Message Body -->
              <div style="border-top: 1px solid #f1f5f9; padding-top: 20px; color: #334155; font-size: 15px; line-height: 1.7;">
                <p style="margin: 0;">${formattedContent}</p>
              </div>

              <!-- Action Button -->
              <div style="margin-top: 32px; padding-top: 24px; border-top: 1px solid #f1f5f9;">
                <a href="${postUrl}" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 24px; border-radius: 8px; letter-spacing: 0.2px;">
                  View on News Feed &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fafbfc; padding: 20px 32px; border-top: 1px solid #edf2f7; text-align: left;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                You received this notice as an active employee of <strong>${companyName}</strong>.
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #94a3b8;">
                Internal Communications &bull; HR Management System
              </p>
            </td>
          </tr>

        </table>
      </body>
      </html>
    `,
  };

  return transporter.sendMail(mailOptions);
};

module.exports = { sendQuotationEmail, sendInvoiceEmail, sendPasswordResetEmail, sendNewsFeedEmail };
