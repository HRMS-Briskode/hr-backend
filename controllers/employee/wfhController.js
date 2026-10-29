// @ts-nocheck
const jwt = require("jsonwebtoken");
const wfhService = require("../../services/wfhService");
const User = require("../../models/User");
const CompanySetting = require("../../models/CompanySetting");
const WFHRequest = require("../../models/WFHRequest");
const notificationService = require("../../services/notificationService");
const { sendWFHDecisionEmail } = require("../../services/emailService");
const { renderWFHActionHtml } = require("../../utils/wfhActionHtml");

const resolveCode = (err, fallback = 500) => err?.statusCode || fallback;

const getUrls = (req) => {
  let origin = req.headers.origin;
  if (!origin && req.headers.referer) {
    try {
      origin = new URL(req.headers.referer).origin;
    } catch (_) {}
  }

  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.get("host");

  const serverUrl =
    process.env.SERVER_URL ||
    (host ? `${protocol}://${host}` : "http://localhost:8000");

  const clientUrl =
    process.env.CLIENT_URL ||
    origin ||
    "http://localhost:5173";

  return { serverUrl, clientUrl };
};

// ─── Helper: check if request user is an HR admin (same logic as authMiddleware) ─
const isHRAdmin = async (user) => {
  if (user?.role === "admin" || user?.role === "hr") return true;
  if (user?.role === "employee" && user?.employee) {
    try {
      const Employee = require("../../models/Employee");
      const emp = await Employee.findById(user.employee);
      if (emp) {
        const dept = (emp.department || "").toLowerCase();
        const desg = (emp.designation || "").toLowerCase();
        return dept === "hr" || desg === "hr";
      }
    } catch { /* ignore */ }
  }
  return false;
};

// GET /api/wfh  — employee sees own, admin/HR sees all
exports.getWFHRequests = async (req, res) => {
  try {
    const query = { ...req.query };
    // Restrict to own records only for non-admin, non-HR employees
    const adminOrHR = await isHRAdmin(req.user);
    if (!adminOrHR) {
      const user = await User.findById(req.user._id).populate("employee");
      query.employeeId = user?.employee?._id?.toString() || user?.employee?.toString();
    }
    const data = await wfhService.getWFHRequests(query);
    return res.json({ success: true, data });
  } catch (err) {
    console.error("getWFHRequests error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// GET /api/wfh/stats
exports.getWFHStats = async (req, res) => {
  try {
    let { employeeId } = req.query;
    // For non-admin, non-HR employees: restrict to own stats
    const adminOrHR = await isHRAdmin(req.user);
    if (!adminOrHR) {
      const user = await User.findById(req.user._id).populate("employee");
      employeeId = user?.employee?._id?.toString() || user?.employee?.toString();
    }
    // adminOrHR with no employeeId in query → pass null → service returns aggregate stats
    const data = await wfhService.getWFHStats(employeeId || null);
    return res.json({ success: true, data });
  } catch (err) {
    console.error("getWFHStats error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// GET /api/wfh/today  — is today a WFH day for the calling employee?
exports.getTodayWFH = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate("employee");
    const employeeId = user?.employee?._id?.toString() || user?.employee?.toString();
    const companySettings = await CompanySetting.findOne();
    const isGlobalWFH = !!companySettings?.globalWFH;
    const wfh = !isGlobalWFH ? await wfhService.getTodayWFH(employeeId) : null;
    return res.json({ success: true, data: wfh || null, isWFHDay: isGlobalWFH || !!wfh, isGlobalWFH });
  } catch (err) {
    console.error("getTodayWFH error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// POST /api/wfh
exports.applyWFH = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate("employee");
    const employeeId = user?.employee?._id?.toString() || user?.employee?.toString() || req.body.employee;
    if (!employeeId) {
      return res.status(400).json({ success: false, message: "Employee profile not linked to this account" });
    }
    const { startDate, endDate, numberOfDays, reason } = req.body;
    const { serverUrl, clientUrl } = getUrls(req);

    const data = await wfhService.applyWFH(
      { employee: employeeId, startDate, endDate, numberOfDays, reason },
      { serverUrl, clientUrl }
    );
    return res.status(201).json({ success: true, data, message: "WFH request submitted successfully" });
  } catch (err) {
    console.error("applyWFH error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// PUT /api/wfh/:id  — admin approve/reject
exports.updateWFHStatus = async (req, res) => {
  try {
    const { clientUrl } = getUrls(req);
    const data = await wfhService.updateWFHStatus(
      req.params.id,
      req.body,
      req.user?._id || null,
      { clientUrl }
    );
    return res.json({ success: true, data, message: `WFH request ${req.body.status.toLowerCase()} successfully` });
  } catch (err) {
    console.error("updateWFHStatus error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// DELETE /api/wfh/:id  — employee self-cancel
exports.cancelWFH = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate("employee");
    const employeeId = user?.employee?._id?.toString() || user?.employee?.toString();
    await wfhService.cancelWFH(req.params.id, employeeId);
    return res.json({ success: true, message: "WFH request cancelled" });
  } catch (err) {
    console.error("cancelWFH error:", err);
    return res.status(resolveCode(err)).json({ success: false, message: err.message });
  }
};

// GET /api/wfh/action  — 1-Click WFH Action from Email (Approve / Reject)
exports.handleEmailWFHAction = async (req, res) => {
  const { token, decision } = req.query;
  const { clientUrl } = getUrls(req);

  let companyName = "Briskode Technology";
  try {
    const comp = await CompanySetting.findOne().lean();
    if (comp?.name) companyName = comp.name;
  } catch (_) {}

  // 1. Validate decision parameter
  if (!decision || !["Approved", "Rejected"].includes(decision)) {
    return res.status(400).send(
      renderWFHActionHtml({
        title: "Invalid Request",
        subtitle: "The decision parameter must be either 'Approved' or 'Rejected'.",
        type: "error",
        clientUrl,
        companyName,
      })
    );
  }

  // 2. Validate token presence
  if (!token) {
    return res.status(400).send(
      renderWFHActionHtml({
        title: "Action Link Missing Token",
        subtitle: "No security verification token was supplied with this action request.",
        type: "error",
        clientUrl,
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
      renderWFHActionHtml({
        title: "Action Link Expired or Invalid",
        subtitle: "This security link has expired or is invalid. Please review and manage WFH requests directly inside the HRMS portal.",
        type: "error",
        clientUrl,
        companyName,
      })
    );
  }

  if (decoded?.type !== "wfh_email_action" || !decoded?.wfhId) {
    return res.status(400).send(
      renderWFHActionHtml({
        title: "Invalid Security Token",
        subtitle: "This link token is not recognized for processing Work From Home applications.",
        type: "error",
        clientUrl,
        companyName,
      })
    );
  }

  try {
    // 4. Fetch the WFH application
    const wfh = await WFHRequest.findById(decoded.wfhId).populate(
      "employee",
      "firstName lastName email employeeId department designation"
    );

    if (!wfh) {
      return res.status(404).send(
        renderWFHActionHtml({
          title: "WFH Application Not Found",
          subtitle: "The requested Work From Home application could not be located in the database.",
          type: "error",
          clientUrl,
          companyName,
        })
      );
    }

    // 5. If already processed, show informative status page
    if (wfh.status !== "Pending") {
      return res.status(200).send(
        renderWFHActionHtml({
          title: "WFH Already Processed",
          subtitle: `This WFH application was already ${wfh.status.toLowerCase()} previously. No further action was taken.`,
          type: "info",
          statusBadge: wfh.status,
          wfh,
          clientUrl,
          companyName,
        })
      );
    }

    // 6. Update status to Approved or Rejected
    wfh.status = decision;
    wfh.managerNotes = `Reviewed & ${decision} via 1-Click Email Action`;
    wfh.updatedAt = new Date();
    await wfh.save();

    // 7. In-app notification to employee user
    const employeeUser = await User.findOne({ employee: wfh.employee?._id });
    if (employeeUser) {
      const empName = `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim();
      await notificationService.createNotification({
        recipientUser: employeeUser._id,
        title: `WFH ${decision.toLowerCase()}`,
        message: `${empName || "Your"} Work From Home request from ${new Date(wfh.startDate).toDateString()} to ${new Date(wfh.endDate).toDateString()} was ${decision.toLowerCase()} via email action.`,
        type: "wfh_status",
        link: "/wfh",
      });
    }

    // 8. Send decision email to the employee
    if (wfh.employee?.email) {
      sendWFHDecisionEmail({
        recipient: wfh.employee.email,
        employeeName: `${wfh.employee?.firstName || ""} ${wfh.employee?.lastName || ""}`.trim(),
        wfh,
        decision,
        managerNotes: wfh.managerNotes,
        portalUrl: `${clientUrl}/dashboard`,
        companyName,
      }).catch((emailErr) => console.error("Failed to send WFH decision email to employee:", emailErr));
    }

    // 9. Render clean confirmation page
    return res.status(200).send(
      renderWFHActionHtml({
        title: `WFH Request ${decision}`,
        subtitle: `You have successfully ${decision.toLowerCase()} the Work From Home request. An email notification has been dispatched to ${wfh.employee?.firstName || "the employee"}.`,
        type: decision === "Approved" ? "success" : "rejected",
        statusBadge: decision,
        wfh,
        clientUrl,
        companyName,
      })
    );
  } catch (error) {
    console.error("Error processing email WFH action:", error);
    return res.status(500).send(
      renderWFHActionHtml({
        title: "Server Error",
        subtitle: "An error occurred while processing this action. Please check the HRMS portal.",
        type: "error",
        clientUrl,
        companyName,
      })
    );
  }
};

