// @ts-nocheck
const jwt = require("jsonwebtoken");
const Leave = require("../../models/Leave");
const User = require("../../models/User");
const CompanySetting = require("../../models/CompanySetting");
const leaveService = require("../../services/leaveService");
const notificationService = require("../../services/notificationService");
const { sendLeaveDecisionEmail } = require("../../services/emailService");
const { renderActionHtml } = require("../../utils/leaveActionHtml");

const resolveStatusCode = (error, fallback = 500) => error?.statusCode || fallback;

// Get all leaves for an employee
exports.getLeaves = async (req, res) => {
  try {
    const leaves = await leaveService.getLeaves(req.query);

    return res.json({
      success: true,
      data: leaves,
    });
  } catch (error) {
    console.error("Error fetching leaves:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch leaves", error: error.message });
  }
};

// Get leave statistics for an employee
exports.getLeaveStats = async (req, res) => {
  try {
    const stats = await leaveService.getLeaveStats(req.query.employeeId);

    return res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Error fetching leave stats:", error);
    return res.status(resolveStatusCode(error, 500)).json({ success: false, message: "Failed to fetch leave stats", error: error.message });
  }
};

// Create a new leave request
exports.createLeave = async (req, res) => {
  try {
    let origin = req.headers.origin;
    if (!origin && req.headers.referer) {
      try {
        origin = new URL(req.headers.referer).origin;
      } catch (_) {}
    }

    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.get("host");

    const detectedServerUrl = host ? `${protocol}://${host}` : null;
    const serverUrl =
      process.env.SERVER_URL && !process.env.SERVER_URL.includes("localhost")
        ? process.env.SERVER_URL
        : host && !host.includes("localhost")
        ? detectedServerUrl
        : process.env.SERVER_URL || detectedServerUrl || "http://localhost:8000";

    const clientUrl =
      process.env.CLIENT_URL && !process.env.CLIENT_URL.includes("localhost")
        ? process.env.CLIENT_URL
        : origin && !origin.includes("localhost")
        ? origin
        : process.env.CLIENT_URL || origin || "http://localhost:5174";

    const newLeave = await leaveService.createLeave(req.body, { serverUrl, clientUrl });

    return res.status(201).json({
      success: true,
      data: newLeave,
      message: "Leave request submitted successfully",
    });
  } catch (error) {
    console.error("Error creating leave:", error);
    return res.status(resolveStatusCode(error, 500)).json({
      success: false,
      message: error.message || "Failed to create leave request",
      error: error.message,
    });
  }
};

// Get recent leave requests for an employee
exports.getRecentLeaves = async (req, res) => {
  try {
    const leaves = await leaveService.getRecentLeaves(req.query.employeeId);

    return res.json({
      success: true,
      data: leaves,
    });
  } catch (error) {
    console.error("Error fetching recent leaves:", error);
    return res.status(resolveStatusCode(error, 500)).json({ success: false, message: "Failed to fetch recent leaves", error: error.message });
  }
};

// Update a leave request (approve/reject/cancel)
exports.updateLeave = async (req, res) => {
  try {
    let origin = req.headers.origin;
    if (!origin && req.headers.referer) {
      try {
        origin = new URL(req.headers.referer).origin;
      } catch (_) {}
    }

    const clientUrl =
      process.env.CLIENT_URL && !process.env.CLIENT_URL.includes("localhost")
        ? process.env.CLIENT_URL
        : origin && !origin.includes("localhost")
        ? origin
        : process.env.CLIENT_URL || origin || "http://localhost:5174";

    const leave = await leaveService.updateLeave(
      req.params.leaveId,
      req.body,
      req.user?._id || null,
      { clientUrl }
    );

    return res.json({
      success: true,
      data: leave,
      message: `Leave ${req.body.status.toLowerCase()} successfully`,
    });
  } catch (error) {
    console.error("Error updating leave:", error);
    return res.status(resolveStatusCode(error, 500)).json({ success: false, message: "Failed to update leave", error: error.message });
  }
};

// Delete a leave request (only if pending)
exports.deleteLeave = async (req, res) => {
  try {
    await leaveService.deleteLeave(req.params.leaveId);

    return res.json({
      success: true,
      message: "Leave request deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting leave:", error);
    return res.status(resolveStatusCode(error, 500)).json({ success: false, message: "Failed to delete leave", error: error.message });
  }
};

// 1-Click Leave Action from Email (Approve / Reject)
exports.handleEmailLeaveAction = async (req, res) => {
  const { token, decision } = req.query;
  const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5174";

  let companyName = "Briskode Technology";
  try {
    const comp = await CompanySetting.findOne().lean();
    if (comp?.name) companyName = comp.name;
  } catch (_) {}

  // 1. Validate decision parameter
  if (!decision || !["Approved", "Rejected"].includes(decision)) {
    return res.status(400).send(
      renderActionHtml({
        title: "Invalid Request",
        subtitle: "The decision parameter must be either 'Approved' or 'Rejected'.",
        type: "error",
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  }

  // 2. Validate token presence
  if (!token) {
    return res.status(400).send(
      renderActionHtml({
        title: "Action Link Missing Token",
        subtitle: "No security verification token was supplied with this action request.",
        type: "error",
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  }

  // 3. Verify JWT token
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || "hrflow_super_secret_key_2026");
  } catch (err) {
    return res.status(400).send(
      renderActionHtml({
        title: "Action Link Expired or Invalid",
        subtitle: "This security link has expired or is invalid. Please review and manage leave requests directly inside the HRMS portal.",
        type: "error",
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  }

  if (decoded?.type !== "leave_email_action" || !decoded?.leaveId) {
    return res.status(400).send(
      renderActionHtml({
        title: "Invalid Security Token",
        subtitle: "This link token is not recognized for processing leave applications.",
        type: "error",
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  }

  try {
    // 4. Fetch the leave application
    const leave = await Leave.findById(decoded.leaveId).populate(
      "employee",
      "firstName lastName email employeeId department designation"
    );

    if (!leave) {
      return res.status(404).send(
        renderActionHtml({
          title: "Leave Application Not Found",
          subtitle: "The requested leave application could not be located in the database.",
          type: "error",
          clientUrl: CLIENT_URL,
          companyName,
        })
      );
    }

    // 5. If already processed, show informative status page
    if (leave.status !== "Pending") {
      return res.status(200).send(
        renderActionHtml({
          title: "Leave Already Processed",
          subtitle: `This leave application was already ${leave.status.toLowerCase()} previously. No further action was taken.`,
          type: "info",
          statusBadge: leave.status,
          leave,
          clientUrl: CLIENT_URL,
          companyName,
        })
      );
    }

    // 6. Update status to Approved or Rejected
    leave.status = decision;
    leave.managerNotes = `Reviewed & ${decision} via 1-Click Email Action`;
    leave.updatedAt = new Date();
    await leave.save();

    // 7. Sync attendance
    await leaveService.syncLeaveAttendance(leave, decision);

    // 8. In-app notification to employee user
    const employeeUser = await User.findOne({ employee: leave.employee?._id });
    if (employeeUser) {
      const empName = `${leave.employee?.firstName || ""} ${leave.employee?.lastName || ""}`.trim();
      await notificationService.createNotification({
        recipientUser: employeeUser._id,
        title: `Leave ${decision.toLowerCase()}`,
        message: `${empName || "Your"} leave request for ${leave.leaveType} was ${decision.toLowerCase()} via email action.`,
        type: "leave_status",
        link: "/leaves",
      });
    }

    // 9. Send decision email to the employee
    if (leave.employee?.email) {
      sendLeaveDecisionEmail({
        recipient: leave.employee.email,
        employeeName: `${leave.employee?.firstName || ""} ${leave.employee?.lastName || ""}`.trim(),
        leave,
        decision,
        managerNotes: leave.managerNotes,
        portalUrl: `${CLIENT_URL}/leaves`,
        companyName,
      }).catch((emailErr) => console.error("Failed to send leave decision email to employee:", emailErr));
    }

    // 10. Render clean confirmation page
    return res.status(200).send(
      renderActionHtml({
        title: `Leave Request ${decision}`,
        subtitle: `You have successfully ${decision.toLowerCase()} the ${leave.leaveType} request. An email notification has been dispatched to ${leave.employee?.firstName || "the employee"}.`,
        type: decision === "Approved" ? "success" : "rejected",
        statusBadge: decision,
        leave,
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  } catch (error) {
    console.error("Error processing email leave action:", error);
    return res.status(500).send(
      renderActionHtml({
        title: "Server Error",
        subtitle: "An error occurred while processing this action. Please check the HRMS portal.",
        type: "error",
        clientUrl: CLIENT_URL,
        companyName,
      })
    );
  }
};
