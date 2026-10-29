const jwt = require("jsonwebtoken");
const WFHRequest = require("../models/WFHRequest");
const User = require("../models/User");
const CompanySetting = require("../models/CompanySetting");
const notificationService = require("./notificationService");
const { sendWFHApplicationEmail, sendWFHDecisionEmail } = require("./emailService");

const withStatus = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// ─── Resolve Admin & HR Emails ───────────────────────────────
const getAdminAndHrEmails = async () => {
  const recipients = new Set();
  try {
    const company = await CompanySetting.findOne().lean();
    if (company?.hrEmail) recipients.add(company.hrEmail.trim().toLowerCase());
    if (company?.email) recipients.add(company.email.trim().toLowerCase());
  } catch (err) {
    console.error("Error fetching company setting emails for WFH:", err);
  }

  if (process.env.EMAIL_USER) {
    recipients.add(process.env.EMAIL_USER.trim().toLowerCase());
  }

  if (recipients.size === 0) {
    recipients.add("hr@briskodetechnology.com");
    recipients.add("briskodetechnology@gmail.com");
  }

  return Array.from(recipients);
};

// ─── Build date range for a given day in IST ─────────────────
const dayRange = (date = new Date()) => {
  const dateStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);
  return { start, end, dateStr };
};

// ─── Apply for WFH ────────────────────────────────────────────
const applyWFH = async (
  { employee, startDate, endDate, numberOfDays, reason },
  context = {}
) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  end.setUTCHours(23, 59, 59, 999);

  if (start > end) throw withStatus("Start date must be before or equal to end date", 400);

  // Check for overlapping pending/approved WFH requests
  const overlap = await WFHRequest.findOne({
    employee,
    status: { $in: ["Pending", "Approved"] },
    startDate: { $lte: end },
    endDate: { $gte: start },
  });
  if (overlap) throw withStatus("You already have a WFH request for overlapping dates", 400);

  const wfh = await WFHRequest.create({
    employee,
    startDate: start,
    endDate: end,
    numberOfDays,
    reason,
    status: "Pending",
  });

  await wfh.populate("employee", "firstName lastName email employeeId department designation");
  const empName = `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim();

  await notificationService.createNotification({
    recipientRole: "admin",
    title: "New WFH Request",
    message: `${empName || "An employee"} requested Work From Home from ${start.toDateString()} to ${end.toDateString()}.`,
    type: "wfh_request",
    link: "/wfh",
  });

  // Asynchronously send 1-click review email to Admin & HR
  (async () => {
    try {
      const token = jwt.sign(
        { wfhId: wfh._id.toString(), type: "wfh_email_action" },
        process.env.JWT_SECRET || "hrflow_super_secret_key_2026",
        { expiresIn: "7d" }
      );
      const SERVER_URL = process.env.SERVER_URL || context.serverUrl;
      const CLIENT_URL = process.env.CLIENT_URL || context.clientUrl;
      const approveUrl = `${SERVER_URL}/api/wfh/action?token=${encodeURIComponent(token)}&decision=Approved`;
      const rejectUrl = `${SERVER_URL}/api/wfh/action?token=${encodeURIComponent(token)}&decision=Rejected`;
      const portalUrl = `${CLIENT_URL}/dashboard`;

      const [adminHrEmails, company] = await Promise.all([
        getAdminAndHrEmails(),
        CompanySetting.findOne().lean(),
      ]);

      await sendWFHApplicationEmail({
        recipients: adminHrEmails,
        employee: wfh.employee,
        wfh,
        approveUrl,
        rejectUrl,
        portalUrl,
        companyName: company?.name || process.env.COMPANY_NAME || "Briskode Technology",
      });
    } catch (emailErr) {
      console.error("Failed to send WFH notification email to Admin/HR:", emailErr);
    }
  })();

  return wfh;
};

// ─── Get WFH requests (employee sees own, admin sees all/filtered) ─
const getWFHRequests = async (query = {}) => {
  const filter = {};
  if (query.employeeId) filter.employee = query.employeeId;
  if (query.status) filter.status = query.status;

  return WFHRequest.find(filter)
    .populate("employee", "firstName lastName employeeId department designation")
    .populate("approvedBy", "name email")
    .sort({ createdAt: -1 });
};

// ─── WFH stats — per-employee or aggregate (admin/HR) ─────────
const getWFHStats = async (employeeId) => {
  const startOfYear = new Date(new Date().getFullYear(), 0, 1);
  const endOfYear   = new Date(new Date().getFullYear(), 11, 31, 23, 59, 59, 999);

  // Base filter — scoped to employee if provided, else org-wide
  const base = employeeId
    ? { employee: employeeId, startDate: { $gte: startOfYear, $lte: endOfYear } }
    : { startDate: { $gte: startOfYear, $lte: endOfYear } };

  const [approved, pending, rejected] = await Promise.all([
    WFHRequest.countDocuments({ ...base, status: "Approved" }),
    WFHRequest.countDocuments({ ...base, status: "Pending" }),
    WFHRequest.countDocuments({ ...base, status: "Rejected" }),
  ]);

  const approvedDocs = await WFHRequest.find({ ...base, status: "Approved" });
  const totalDays = approvedDocs.reduce((sum, r) => sum + r.numberOfDays, 0);

  return { approved, pending, rejected, totalDays };
};

// ─── Check if TODAY is an approved WFH day for an employee ────
const getTodayWFH = async (employeeId, date = new Date()) => {
  if (!employeeId) return null;
  const { start, end } = dayRange(date);

  return WFHRequest.findOne({
    employee: employeeId,
    status: { $in: ["Approved", "approved"] },
    startDate: { $lte: end },
    endDate:   { $gte: start },
  });
};

// ─── Admin: Approve / Reject ───────────────────────────────────
const updateWFHStatus = async (wfhId, { status, managerNotes }, approvedBy, context = {}) => {
  const ALLOWED = ["Approved", "Rejected", "Cancelled"];
  if (!ALLOWED.includes(status)) throw withStatus("Invalid status", 400);

  const wfh = await WFHRequest.findByIdAndUpdate(
    wfhId,
    { status, managerNotes: managerNotes || "", approvedBy: approvedBy || null },
    { new: true }
  ).populate("employee", "firstName lastName email employeeId department designation");

  if (!wfh) throw withStatus("WFH request not found", 404);

  if (["Approved", "Rejected"].includes(status)) {
    const empUser = await User.findOne({ employee: wfh.employee?._id });
    if (empUser) {
      const empName = `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim();
      await notificationService.createNotification({
        recipientUser: empUser._id,
        title: `WFH Request ${status}`,
        message: `Your WFH request from ${new Date(wfh.startDate).toDateString()} to ${new Date(wfh.endDate).toDateString()} has been ${status.toLowerCase()}.`,
        type: "wfh_status",
        link: "/wfh",
      });
    }

    // Send decision email to employee
    if (wfh.employee?.email) {
      (async () => {
        try {
          const company = await CompanySetting.findOne().lean();
          const CLIENT_URL = process.env.CLIENT_URL || context.clientUrl || "http://localhost:5173";
          await sendWFHDecisionEmail({
            recipient: wfh.employee.email,
            employeeName: `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim(),
            wfh,
            decision: status,
            managerNotes: wfh.managerNotes || managerNotes || "",
            portalUrl: `${CLIENT_URL}/dashboard`,
            companyName: company?.name || process.env.COMPANY_NAME || "Briskode Technology",
          });
        } catch (decisionEmailErr) {
          console.error("Failed to send WFH decision email to employee:", decisionEmailErr);
        }
      })();
    }
  }

  return wfh;
};

// ─── Employee: Cancel (Pending only) ──────────────────────────
const cancelWFH = async (wfhId, employeeId) => {
  const wfh = await WFHRequest.findOne({ _id: wfhId, employee: employeeId });
  if (!wfh) throw withStatus("WFH request not found", 404);
  if (wfh.status !== "Pending") throw withStatus("Only pending WFH requests can be cancelled", 400);

  wfh.status = "Cancelled";
  await wfh.save();
  return wfh;
};

module.exports = {
  applyWFH,
  getWFHRequests,
  getWFHStats,
  getTodayWFH,
  updateWFHStatus,
  cancelWFH,
};
