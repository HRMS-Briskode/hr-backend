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

const sendNewsFeedEmail = async ({ recipients, title, content, authorName, clientUrl: customClientUrl }) => {
  if (!recipients || recipients.length === 0) return null;

  const companyName = process.env.COMPANY_NAME || "Briskode Technology";
  const clientUrl = customClientUrl || process.env.CLIENT_URL;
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

const sendLeaveApplicationEmail = async ({
  recipients,
  employee,
  leave,
  approveUrl,
  rejectUrl,
  portalUrl,
  companyName = "Briskode Technology",
}) => {
  if (!recipients || recipients.length === 0) return null;

  const empName = `${employee?.firstName || ""} ${employee?.lastName || ""}`.trim() || "An employee";
  const empId = employee?.employeeId || "—";
  const department = employee?.department || "—";
  const designation = employee?.designation || "—";
  const leaveType = leave?.leaveType || "Leave";
  const startDateStr = new Date(leave.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const endDateStr = new Date(leave.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const numberOfDays = leave.numberOfDays || 1;
  const reason = leave.reason || "Not specified";

  const mailOptions = {
    from: `"${companyName} HRMS" <${process.env.EMAIL_USER}>`,
    to: recipients,
    subject: `[Leave Request] ${empName} — ${leaveType} (${numberOfDays} Day${numberOfDays > 1 ? "s" : ""})`,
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
            <td style="height: 4px; background-color: #2563eb;"></td>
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
                    <span style="display: inline-block; padding: 3px 9px; background-color: #eff6ff; border: 1px solid #dbeafe; border-radius: 6px; font-size: 11px; font-weight: 600; color: #1e40af; letter-spacing: 0.3px;">Leave Request</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <h1 style="margin: 0 0 6px 0; font-size: 20px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.3px;">
                New Leave Application
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #64748b; line-height: 1.5;">
                <strong>${empName}</strong> has submitted a new leave request requiring review.
              </p>

              <!-- Employee & Leave Details Card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Employee</span>
                    <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${empName} <span style="font-weight: 500; color: #64748b;">(${empId})</span></div>
                    <div style="font-size: 12px; color: #475569; margin-top: 1px;">${designation} &bull; ${department}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Leave Type</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${leaveType}</div>
                        </td>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Duration</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${numberOfDays} Day${numberOfDays > 1 ? "s" : ""}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Dates</span>
                    <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-top: 2px;">${startDateStr} &mdash; ${endDateStr}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Reason</span>
                    <div style="font-size: 14px; color: #334155; margin-top: 4px; line-height: 1.6;">${reason}</div>
                  </td>
                </tr>
              </table>

              <!-- 1-Click Action Buttons -->
              <div style="margin: 28px 0 16px 0; text-align: center;">
                <p style="margin: 0 0 16px 0; font-size: 13px; font-weight: 600; color: #475569;">
                  Quick 1-Click Response:
                </p>
                <table align="center" cellpadding="0" cellspacing="0" style="margin: 0 auto;">
                  <tr>
                    <td style="padding-right: 12px;">
                      <a href="${approveUrl}" style="display: inline-block; background-color: #16a34a; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 8px; letter-spacing: 0.2px;">
                        ✓ Approve
                      </a>
                    </td>
                    <td>
                      <a href="${rejectUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 8px; letter-spacing: 0.2px;">
                        ✕ Reject
                      </a>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Secondary Portal Link -->
              <div style="text-align: center; margin-top: 20px;">
                <a href="${portalUrl}" style="font-size: 12px; color: #64748b; text-decoration: underline;">
                  Or view full request in HRMS portal &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fafbfc; padding: 20px 32px; border-top: 1px solid #edf2f7; text-align: left;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                You received this notice because you are designated as an Admin/HR for <strong>${companyName}</strong>.
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #94a3b8;">
                HR Management System &bull; Leave Workflow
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

const sendLeaveDecisionEmail = async ({
  recipient,
  employeeName,
  leave,
  decision, // "Approved" | "Rejected"
  managerNotes = "",
  portalUrl,
  companyName = "Briskode Technology",
}) => {
  if (!recipient) return null;

  const isApproved = decision === "Approved";
  const accentColor = isApproved ? "#16a34a" : "#dc2626";
  const badgeBg = isApproved ? "#f0fdf4" : "#fef2f2";
  const badgeBorder = isApproved ? "#bbf7d0" : "#fecaca";
  const badgeText = isApproved ? "#15803d" : "#b91c1c";

  const leaveType = leave?.leaveType || "Leave";
  const startDateStr = new Date(leave.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const endDateStr = new Date(leave.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const numberOfDays = leave.numberOfDays || 1;

  const mailOptions = {
    from: `"${companyName} HRMS" <${process.env.EMAIL_USER}>`,
    to: recipient,
    subject: `[Leave ${decision}] Your ${leaveType} Request`,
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
            <td style="height: 4px; background-color: ${accentColor};"></td>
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
                    <span style="display: inline-block; padding: 4px 12px; background-color: ${badgeBg}; border: 1px solid ${badgeBorder}; border-radius: 6px; font-size: 12px; font-weight: 700; color: ${badgeText}; letter-spacing: 0.3px;">
                      ${isApproved ? "✓ Approved" : "✕ Rejected"}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <h1 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.3px;">
                Leave Request ${decision}
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #64748b; line-height: 1.6;">
                Dear <strong>${employeeName || "Employee"}</strong>,<br/>
                Your request for <strong>${leaveType}</strong> has been reviewed and <strong>${decision.toLowerCase()}</strong> by HR / Management.
              </p>

              <!-- Leave Summary Box -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50%">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Leave Type</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${leaveType}</div>
                        </td>
                        <td width="50%">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Duration</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${numberOfDays} Day${numberOfDays > 1 ? "s" : ""}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px; ${managerNotes ? "border-bottom: 1px solid #edf2f7;" : ""}">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Dates</span>
                    <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-top: 2px;">${startDateStr} &mdash; ${endDateStr}</div>
                  </td>
                </tr>
                ${
                  managerNotes
                    ? `<tr>
                        <td style="padding: 16px 20px;">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Manager / HR Remarks</span>
                          <div style="font-size: 14px; color: #334155; margin-top: 4px; line-height: 1.6;">${managerNotes}</div>
                        </td>
                      </tr>`
                    : ""
                }
              </table>

              ${
                isApproved
                  ? `<div style="background-color: #f0fdf4; border: 1px solid #dcfce7; border-radius: 8px; padding: 12px 16px; margin-bottom: 24px;">
                      <p style="margin: 0; font-size: 13px; color: #166534; line-height: 1.5;">
                        Your attendance calendar will automatically reflect <strong>On Leave</strong> for these dates.
                      </p>
                    </div>`
                  : ""
              }

              <!-- View in Portal Button -->
              <div style="margin-top: 28px;">
                <a href="${portalUrl}" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 24px; border-radius: 8px; letter-spacing: 0.2px;">
                  View My Leaves in Portal &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fafbfc; padding: 20px 32px; border-top: 1px solid #edf2f7; text-align: left;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                You received this email because you applied for leave at <strong>${companyName}</strong>.
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #94a3b8;">
                HR Management System &bull; Confidential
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

const sendWFHApplicationEmail = async ({
  recipients,
  employee,
  wfh,
  approveUrl,
  rejectUrl,
  portalUrl,
  companyName = "Briskode Technology",
}) => {
  if (!recipients || recipients.length === 0) return null;

  const empName = `${employee?.firstName || ""} ${employee?.lastName || ""}`.trim() || "An employee";
  const empId = employee?.employeeId || "—";
  const department = employee?.department || "—";
  const designation = employee?.designation || "—";
  const startDateStr = new Date(wfh.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const endDateStr = new Date(wfh.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const numberOfDays = wfh.numberOfDays || 1;
  const reason = wfh.reason || "Not specified";

  const mailOptions = {
    from: `"${companyName} HRMS" <${process.env.EMAIL_USER}>`,
    to: recipients,
    subject: `[WFH Request] ${empName} — Work From Home (${numberOfDays} Day${numberOfDays > 1 ? "s" : ""})`,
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
            <td style="height: 4px; background-color: #3b82f6;"></td>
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
                    <span style="display: inline-block; padding: 3px 9px; background-color: #eff6ff; border: 1px solid #dbeafe; border-radius: 6px; font-size: 11px; font-weight: 600; color: #1d4ed8; letter-spacing: 0.3px;">🏠 WFH Request</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 32px 24px;">
              <h1 style="margin: 0 0 6px 0; font-size: 20px; font-weight: 700; color: #0f172a; line-height: 1.35; letter-spacing: -0.3px;">
                New Work From Home Application
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #64748b; line-height: 1.5;">
                <strong>${empName}</strong> has requested permission to Work From Home.
              </p>

              <!-- Details Card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Employee</span>
                    <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${empName} <span style="font-weight: 500; color: #64748b;">(${empId})</span></div>
                    <div style="font-size: 12px; color: #475569; margin-top: 1px;">${designation} &bull; ${department}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Request Type</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">Work From Home</div>
                        </td>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Duration</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${numberOfDays} Day${numberOfDays > 1 ? "s" : ""}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px; border-bottom: 1px solid #edf2f7;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Dates</span>
                    <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-top: 2px;">${startDateStr} &mdash; ${endDateStr}</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 20px;">
                    <span style="font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Reason</span>
                    <div style="font-size: 14px; color: #334155; margin-top: 4px; line-height: 1.6;">${reason}</div>
                  </td>
                </tr>
              </table>

              <!-- 1-Click Action Buttons -->
              <div style="margin: 28px 0 16px 0; text-align: center;">
                <p style="margin: 0 0 16px 0; font-size: 13px; font-weight: 600; color: #475569;">
                  Quick 1-Click Response:
                </p>
                <table align="center" cellpadding="0" cellspacing="0" style="margin: 0 auto;">
                  <tr>
                    <td style="padding-right: 12px;">
                      <a href="${approveUrl}" style="display: inline-block; background-color: #16a34a; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 8px; letter-spacing: 0.2px;">
                        ✓ Approve
                      </a>
                    </td>
                    <td>
                      <a href="${rejectUrl}" style="display: inline-block; background-color: #dc2626; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 12px 28px; border-radius: 8px; letter-spacing: 0.2px;">
                        ✕ Reject
                      </a>
                    </td>
                  </tr>
                </table>
              </div>

              <!-- Secondary Portal Link -->
              <div style="text-align: center; margin-top: 20px;">
                <a href="${portalUrl}" style="font-size: 12px; color: #64748b; text-decoration: underline;">
                  Or view full request in HRMS portal &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fafbfc; padding: 20px 32px; border-top: 1px solid #edf2f7; text-align: left;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                You received this notice because you are designated as an Admin/HR for <strong>${companyName}</strong>.
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #94a3b8;">
                HR Management System &bull; WFH Workflow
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

const sendWFHDecisionEmail = async ({
  recipient,
  employeeName,
  wfh,
  decision, // "Approved" | "Rejected"
  managerNotes = "",
  portalUrl,
  companyName = "Briskode Technology",
}) => {
  if (!recipient) return null;

  const isApproved = decision === "Approved";
  const accentColor = isApproved ? "#16a34a" : "#dc2626";
  const badgeBg = isApproved ? "#f0fdf4" : "#fef2f2";
  const badgeBorder = isApproved ? "#bbf7d0" : "#fecaca";
  const badgeText = isApproved ? "#15803d" : "#b91c1c";

  const startDateStr = new Date(wfh.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const endDateStr = new Date(wfh.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const numberOfDays = wfh.numberOfDays || 1;

  const mailOptions = {
    from: `"${companyName} HRMS" <${process.env.EMAIL_USER}>`,
    to: recipient,
    subject: `[WFH ${decision}] Your Work From Home Request`,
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
            <td style="height: 4px; background-color: ${accentColor};"></td>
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
                    <span style="display: inline-block; padding: 3px 10px; background-color: ${badgeBg}; border: 1px solid ${badgeBorder}; border-radius: 6px; font-size: 12px; font-weight: 700; color: ${badgeText}; text-transform: uppercase; letter-spacing: 0.4px;">
                      ${decision}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 32px 32px 28px;">
              <h1 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 700; color: #0f172a; letter-spacing: -0.3px;">
                WFH Request ${decision}
              </h1>
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #64748b; line-height: 1.5;">
                Hello <strong>${employeeName || "there"}</strong>, your Work From Home application has been reviewed and marked as <strong>${decision.toLowerCase()}</strong>.
              </p>

              <!-- Details Summary Card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 14px 20px; border-bottom: 1px solid #edf2f7;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Type</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">Work From Home (WFH)</div>
                        </td>
                        <td width="50%" style="vertical-align: top;">
                          <span style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Duration</span>
                          <div style="font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px;">${numberOfDays} Day${numberOfDays > 1 ? "s" : ""}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 14px 20px; border-bottom: 1px solid #edf2f7;">
                    <span style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Requested Dates</span>
                    <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-top: 2px;">${startDateStr} &mdash; ${endDateStr}</div>
                  </td>
                </tr>
                ${
                  managerNotes
                    ? `<tr>
                        <td style="padding: 14px 20px;">
                          <span style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">Admin / HR Remarks</span>
                          <div style="font-size: 14px; color: #334155; margin-top: 4px; line-height: 1.5;">${managerNotes}</div>
                        </td>
                      </tr>`
                    : ""
                }
              </table>

              ${
                isApproved
                  ? `<div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
                      <p style="margin: 0; font-size: 13px; color: #15803d; line-height: 1.5;">
                        <strong>Note:</strong> You can check in remotely from home during these approved dates without office geofence restrictions.
                      </p>
                    </div>`
                  : ""
              }

              <!-- View in Portal Button -->
              <div style="margin-top: 28px;">
                <a href="${portalUrl}" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 13px; font-weight: 600; text-decoration: none; padding: 11px 24px; border-radius: 8px; letter-spacing: 0.2px;">
                  View WFH Status in Portal &rarr;
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #fafbfc; padding: 20px 32px; border-top: 1px solid #edf2f7; text-align: left;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                You received this email because you applied for Work From Home at <strong>${companyName}</strong>.
              </p>
              <p style="margin: 4px 0 0 0; font-size: 11px; color: #94a3b8;">
                HR Management System &bull; Confidential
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

module.exports = {
  sendQuotationEmail,
  sendInvoiceEmail,
  sendPasswordResetEmail,
  sendNewsFeedEmail,
  sendLeaveApplicationEmail,
  sendLeaveDecisionEmail,
  sendWFHApplicationEmail,
  sendWFHDecisionEmail,
};

