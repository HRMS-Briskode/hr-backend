// @ts-nocheck

const attendanceEmployeeService = require("../../services/attendance/attendanceEmployeeService");
const { sendSuccess, sendError, sendBadRequest } = require("../../utils/responseHandler");

const checkIn = async (req, res) => {
  try {
    const { latitude, longitude } = req.body || {};
    const record = await attendanceEmployeeService.employeeCheckIn(req.user?._id, { latitude, longitude });
    return sendSuccess(res, record, "Checked in successfully", 201);
  } catch (error) {
    if (error.statusCode === 400) {
      return sendBadRequest(res, error.message);
    }
    return sendError(res, error.message, error.statusCode || 500, error.message);
  }
};

const checkOut = async (req, res) => {
  try {
    const { latitude, longitude, workUpdate } = req.body || {};
    const record = await attendanceEmployeeService.employeeCheckOut(req.user?._id, { latitude, longitude }, workUpdate);
    return sendSuccess(res, record, "Checked out successfully");
  } catch (error) {
    if (error.statusCode === 400) {
      return sendBadRequest(res, error.message);
    }
    return sendError(res, error.message, error.statusCode || 500, error.message);
  }
};

const CompanySetting = require("../../models/CompanySetting");
const notificationService = require("../../services/notificationService");

const getGlobalWFH = async (req, res) => {
  try {
    const settings = await CompanySetting.findOne();
    return sendSuccess(res, { globalWFH: Boolean(settings?.globalWFH) });
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

const toggleGlobalWFH = async (req, res) => {
  try {
    let settings = await CompanySetting.findOne();
    if (!settings) {
      settings = new CompanySetting();
    }
    const newStatus = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : !settings.globalWFH;
    settings.globalWFH = newStatus;
    await settings.save();

    // Notify employees
    try {
      if (newStatus) {
        await notificationService.createNotification({
          recipientRole: "employee",
          title: "🏠 Work From Home Enabled",
          message: "Admin/HR has enabled Work From Home for everyone today. You can check in and check out from anywhere without location.",
          type: "wfh_status",
          link: "/attendance",
        });
      } else {
        await notificationService.createNotification({
          recipientRole: "employee",
          title: "🏢 Office Attendance Mode",
          message: "Work From Home has been disabled. Regular office attendance with location verification is now active.",
          type: "wfh_status",
          link: "/attendance",
        });
      }
    } catch (notifErr) {
      console.error("Failed to send WFH notification:", notifErr);
    }

    return sendSuccess(
      res,
      { globalWFH: newStatus },
      newStatus
        ? "Work From Home enabled for everyone! All employees can now check in/out from anywhere without location."
        : "Work From Home disabled. Office location verification restored."
    );
  } catch (error) {
    return sendError(res, error.message, 500);
  }
};

module.exports = {
  checkIn,
  checkOut,
  getGlobalWFH,
  toggleGlobalWFH,
};
