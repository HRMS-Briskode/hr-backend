// @ts-nocheck

const Leave = require("../models/Leave");
const Attendance = require("../models/Attendance");
const User = require("../models/User");
const CompanySetting = require("../models/CompanySetting");
const jwt = require("jsonwebtoken");
const notificationService = require("./notificationService");
const {
  sendLeaveApplicationEmail,
  sendLeaveDecisionEmail,
} = require("./emailService");
const {
  buildLeavesFilter,
  getCurrentYearRange,
  buildOverlapQuery,
  ALLOWED_UPDATE_STATUSES,
} = require("../utils/leaveHelpers");

// Sync attendance records for all days in a leave range
const syncLeaveAttendance = async (leave, status) => {
  const employeeId = leave.employee._id || leave.employee;
  const start = new Date(leave.startDate);
  const end = new Date(leave.endDate);

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dayStart = new Date(d);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(d);
    dayEnd.setHours(23, 59, 59, 999);

    if (status === "Approved") {
      await Attendance.findOneAndUpdate(
        { employee: employeeId, date: { $gte: dayStart, $lte: dayEnd } },
        {
          $set: {
            date: dayStart,
            status: "On Leave",
            leaveType: leave.leaveType,
            checkIn: null,
            checkOut: null,
            hoursWorked: 0,
            remarks: `On Leave: ${leave.leaveType}`,
          },
          $setOnInsert: { employee: employeeId },
        },
        { upsert: true, new: true }
      );
    } else if (status === "Rejected" || status === "Cancelled") {
      await Attendance.deleteMany({
        employee: employeeId,
        date: { $gte: dayStart, $lte: dayEnd },
        status: "On Leave",
      });
    }
  }
};

const withStatus = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getLeaves = async (query) => {
  const filter = buildLeavesFilter(query || {});

  return Leave.find(filter)
    .populate("employee", "firstName lastName email designation")
    .populate("approvedBy", "name email")
    .sort({ createdAt: -1 });
};

const getLeaveStats = async (employeeId) => {
  const { startOfYear, endOfYear } = getCurrentYearRange();

  const [totalApproved, totalPending, totalRejected] = await Promise.all([
    Leave.countDocuments({
      employee: employeeId,
      status: "Approved",
      startDate: { $gte: startOfYear, $lte: endOfYear },
    }),
    Leave.countDocuments({
      employee: employeeId,
      status: "Pending",
      startDate: { $gte: startOfYear, $lte: endOfYear },
    }),
    Leave.countDocuments({
      employee: employeeId,
      status: "Rejected",
      startDate: { $gte: startOfYear, $lte: endOfYear },
    }),
  ]);

  const approvedLeaves = await Leave.find({
    employee: employeeId,
    status: "Approved",
    startDate: { $gte: startOfYear, $lte: endOfYear },
  });

  const totalDaysUsed = approvedLeaves.reduce((sum, leave) => sum + leave.numberOfDays, 0);

  return {
    totalApproved,
    totalPending,
    totalRejected,
    totalDaysUsed,
  };
};

const getAdminAndHrEmails = async () => {
  const recipients = new Set();
  try {
    const company = await CompanySetting.findOne().lean();
    if (company?.hrEmail) recipients.add(company.hrEmail.trim().toLowerCase());
    if (company?.email) recipients.add(company.email.trim().toLowerCase());
  } catch (err) {
    console.error("Error fetching company setting emails:", err);
  }

  try {
    const users = await User.find({ role: { $in: ["admin", "hr"] }, isActive: { $ne: false } }).select("email").lean();
    users.forEach((u) => {
      if (u.email) recipients.add(u.email.trim().toLowerCase());
    });
  } catch (err) {
    console.error("Error fetching admin/hr users:", err);
  }

  if (recipients.size === 0 && process.env.EMAIL_USER) {
    recipients.add(process.env.EMAIL_USER.trim().toLowerCase());
  }

  return Array.from(recipients);
};

const createLeave = async ({ employee, leaveType, startDate, endDate, numberOfDays, reason }) => {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (start > end) {
    throw withStatus("Start date must be before end date", 400);
  }

  const overlapping = await Leave.findOne(buildOverlapQuery(employee, start, end));
  if (overlapping) {
    throw withStatus("You already have a leave request for overlapping dates", 400);
  }

  const newLeave = new Leave({
    employee,
    leaveType,
    startDate: start,
    endDate: end,
    numberOfDays,
    reason,
    status: "Pending",
  });

  await newLeave.save();
  await newLeave.populate("employee", "firstName lastName email employeeId department designation");

  const employeeName = `${newLeave.employee?.firstName || ""} ${newLeave.employee?.lastName || ""}`.trim();
  await notificationService.createNotification({
    recipientRole: "admin",
    title: "New leave request",
    message: `${employeeName || "An employee"} requested ${leaveType} from ${start.toDateString()} to ${end.toDateString()}.`,
    type: "leave_request",
    link: "/leaves",
  });

  // Asynchronously send 1-click review email to Admin & HR
  (async () => {
    try {
      const token = jwt.sign(
        { leaveId: newLeave._id.toString(), type: "leave_email_action" },
        process.env.JWT_SECRET || "hrflow_super_secret_key_2026",
        { expiresIn: "7d" }
      );
      const SERVER_URL = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 8000}`;
      const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5174";
      const approveUrl = `${SERVER_URL}/api/leaves/action?token=${encodeURIComponent(token)}&decision=Approved`;
      const rejectUrl = `${SERVER_URL}/api/leaves/action?token=${encodeURIComponent(token)}&decision=Rejected`;
      const portalUrl = `${CLIENT_URL}/leaves`;

      const [adminHrEmails, company] = await Promise.all([
        getAdminAndHrEmails(),
        CompanySetting.findOne().lean(),
      ]);

      await sendLeaveApplicationEmail({
        recipients: adminHrEmails,
        employee: newLeave.employee,
        leave: newLeave,
        approveUrl,
        rejectUrl,
        portalUrl,
        companyName: company?.name || process.env.COMPANY_NAME || "Briskode Technology",
      });
    } catch (emailErr) {
      console.error("Failed to send leave notification email to Admin/HR:", emailErr);
    }
  })();

  return newLeave;
};

const getRecentLeaves = async (employeeId) => {
  return Leave.find({ employee: employeeId })
    .sort({ createdAt: -1 })
    .limit(5);
};

const updateLeave = async (leaveId, { status, managerNotes }, approvedBy) => {
  if (!ALLOWED_UPDATE_STATUSES.includes(status)) {
    throw withStatus("Invalid status", 400);
  }

  const leave = await Leave.findByIdAndUpdate(
    leaveId,
    {
      status,
      managerNotes: managerNotes || "",
      approvedBy: approvedBy || null,
      updatedAt: new Date(),
    },
    { new: true }
  ).populate("employee", "firstName lastName email employeeId department designation");

  if (!leave) {
    throw withStatus("Leave request not found", 404);
  }

  // Sync attendance records when leave is approved or rejected
  if (["Approved", "Rejected", "Cancelled"].includes(status)) {
    await syncLeaveAttendance(leave, status);
  }

  if (["Approved", "Rejected"].includes(status)) {
    const employeeUser = await User.findOne({ employee: leave.employee?._id });
    if (employeeUser) {
      const employeeName = `${leave.employee?.firstName || ""} ${leave.employee?.lastName || ""}`.trim();
      await notificationService.createNotification({
        recipientUser: employeeUser._id,
        title: `Leave ${status.toLowerCase()}`,
        message: `${employeeName || "Your"} leave request for ${leave.leaveType} was ${status.toLowerCase()}.`,
        type: "leave_status",
        link: "/leaves",
      });
    }

    // Also send decision email to employee
    if (leave.employee?.email) {
      (async () => {
        try {
          const company = await CompanySetting.findOne().lean();
          const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5174";
          await sendLeaveDecisionEmail({
            recipient: leave.employee.email,
            employeeName: `${leave.employee.firstName || ""} ${leave.employee.lastName || ""}`.trim(),
            leave,
            decision: status,
            managerNotes: leave.managerNotes || managerNotes || "",
            portalUrl: `${CLIENT_URL}/leaves`,
            companyName: company?.name || process.env.COMPANY_NAME || "Briskode Technology",
          });
        } catch (decisionEmailErr) {
          console.error("Failed to send leave decision email to employee:", decisionEmailErr);
        }
      })();
    }
  }

  return leave;
};

const deleteLeave = async (leaveId) => {
  const leave = await Leave.findByIdAndDelete(leaveId);

  if (!leave) {
    throw withStatus("Leave request not found", 404);
  }

  return true;
};

module.exports = {
  syncLeaveAttendance,
  getLeaves,
  getLeaveStats,
  createLeave,
  getRecentLeaves,
  updateLeave,
  deleteLeave,
};
