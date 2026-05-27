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

module.exports = { sendQuotationEmail, sendInvoiceEmail };
