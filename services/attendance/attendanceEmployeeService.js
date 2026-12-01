// @ts-nocheck

const Attendance = require("../../models/Attendance");
const User = require("../../models/User");
const Leave = require("../../models/Leave");
const CompanySetting = require("../../models/CompanySetting");
const wfhService = require("../wfhService");
const { calculateHours, buildDateRangeForDay, calculateDistance } = require("../../utils/attendanceHelpers");
const { formatTime12, resolveCheckInStatus, determineAttendanceStatus, HALF_DAY_HOURS } = require("../../utils/attendanceTime");
const { resolveForgottenCheckouts } = require("./attendanceService");

const getUserEmployee = async (userId) => {
  const user = await User.findById(userId).populate("employee");
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }
  if (user.employee) return user.employee;

  if (["admin", "hr"].includes(user.role)) {
    const Employee = require("../../models/Employee");
    let employee = await Employee.findOne({ email: user.email.toLowerCase() });
    if (!employee) {
      const nameParts = (user.name || "Admin").trim().split(" ");
      employee = await Employee.create({
        firstName: nameParts[0] || "Admin",
        lastName: nameParts.slice(1).join(" ") || nameParts[0] || "User",
        email: user.email.toLowerCase(),
        phone: "0000000000",
        department: user.role === "hr" ? "HR" : "Operations",
        designation: user.role === "hr" ? "HR Manager" : "Administrator",
        salary: 0,
        joiningDate: new Date(),
      });
    }
    user.employee = employee._id;
    await user.save();
    return employee;
  }

  const err = new Error("Employee profile not found");
  err.statusCode = 404;
  throw err;
};

const employeeCheckIn = async (userId, coords) => {
  const employee = await getUserEmployee(userId);
  await resolveForgottenCheckouts({ employee: employee._id });
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const isSunday = new Date(`${todayStr}T12:00:00Z`).getUTCDay() === 0;

  if (isSunday) {
    const err = new Error("Check-in is disabled on Sundays (Mon-Sat only)");
    err.statusCode = 400;
    throw err;
  }

  const todayRange = buildDateRangeForDay(todayStr);

  const startOfToday = new Date(`${todayStr}T00:00:00.000Z`);
  const endOfToday = new Date(`${todayStr}T23:59:59.999Z`);

  const approvedLeave = await Leave.findOne({
    employee: employee._id,
    status: "Approved",
    startDate: { $lte: endOfToday },
    endDate: { $gte: startOfToday }
  });

  if (approvedLeave) {
    const err = new Error("You have an approved leave for today and cannot check in");
    err.statusCode = 400;
    throw err;
  }

  let record = await Attendance.findOne({ employee: employee._id, date: todayRange });
  if (record?.status === "On Leave") {
    const err = new Error("You are marked on leave today");
    err.statusCode = 400;
    throw err;
  }
  if (record?.checkIn) {
    const err = new Error("Check-in already recorded");
    err.statusCode = 400;
    throw err;
  }

  // ── Check if today is an approved WFH day or global WFH is enabled ──
  const companySettings = await CompanySetting.findOne();
  const isGlobalWFH = !!companySettings?.globalWFH;
  const wfhRecord = !isGlobalWFH ? await wfhService.getTodayWFH(employee._id, todayStr) : null;
  const isWFHDay = isGlobalWFH || !!wfhRecord;

  if (!isWFHDay) {
    // ── Geofencing radius validation (office check-in only) ──
    if (!coords || coords.latitude === undefined || coords.longitude === undefined) {
      if (companySettings && companySettings.latitude !== undefined && companySettings.longitude !== undefined) {
        coords = { latitude: companySettings.latitude, longitude: companySettings.longitude };
      }
    }

    if (companySettings && companySettings.latitude !== undefined && companySettings.longitude !== undefined && coords && coords.latitude !== undefined && coords.longitude !== undefined) {
      const allowedRadius = Number(companySettings.radius) || 50;
      const distance = calculateDistance(
        Number(coords.latitude),
        Number(coords.longitude),
        Number(companySettings.latitude),
        Number(companySettings.longitude)
      );
      if (distance > allowedRadius) {
        const err = new Error(`Check-in failed: You must be within ${allowedRadius} meters of the office. (Current distance: ${Math.round(distance)}m)`);
        err.statusCode = 400;
        throw err;
      }
    }
  }
  // On WFH days: coords are optional and no radius check is performed

  const checkIn = formatTime12(new Date());
  const status = resolveCheckInStatus(checkIn);

  const locationData = (coords?.latitude !== undefined && coords?.longitude !== undefined)
    ? { lat: coords.latitude, lng: coords.longitude }
    : { lat: null, lng: null };

  if (record) {
    record.checkIn = checkIn;
    record.status = status;
    record.location = locationData;
    record.workMode = isWFHDay ? "WFH" : "Office";
    if (record.remarks && record.remarks.toLowerCase().includes("absent")) {
      record.remarks = "";
    }
    await record.save();
  } else {
    record = await Attendance.create({
      employee: employee._id,
      date: new Date(todayStr),
      status,
      checkIn,
      location: locationData,
      workMode: isWFHDay ? "WFH" : "Office",
    });
  }

  await record.populate("employee", "firstName lastName employeeId department");
  return record;
};

const employeeCheckOut = async (userId, coords, workUpdate) => {
  const employee = await getUserEmployee(userId);
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const todayRange = buildDateRangeForDay(todayStr);

  const companySettings = await CompanySetting.findOne();
  const isGlobalWFH = !!companySettings?.globalWFH;
  const isWFHDay = isGlobalWFH || !!(await wfhService.getTodayWFH(employee._id, todayStr));

  let record = await Attendance.findOne({ employee: employee._id, date: todayRange });
  if (!record) {
    // If no check-in record exists for today, create one so check-out is successfully processed
    record = await Attendance.create({
      employee: employee._id,
      date: new Date(todayStr),
      status: "Present",
      checkIn: "09:30 AM",
      location: {
        lat: companySettings?.latitude || null,
        lng: companySettings?.longitude || null,
      },
      workMode: isWFHDay ? "WFH" : "Office",
    });
  } else if (!record.checkIn) {
    record.checkIn = "09:30 AM";
  }

  if (record.status === "On Leave") {
    const err = new Error("You are marked on leave today");
    err.statusCode = 400;
    throw err;
  }

  // Location coordinates for check-out: fallback to company settings or record check-in location
  let checkOutLat = coords?.latitude;
  let checkOutLng = coords?.longitude;

  if (checkOutLat === undefined || checkOutLng === undefined) {
    if (companySettings && companySettings.latitude !== undefined && companySettings.longitude !== undefined) {
      checkOutLat = companySettings.latitude;
      checkOutLng = companySettings.longitude;
    } else if (record.location?.lat !== undefined && record.location?.lng !== undefined) {
      checkOutLat = record.location.lat;
      checkOutLng = record.location.lng;
    }
  }

  const checkOut = formatTime12(new Date());
  const hoursWorked = calculateHours(record.checkIn, checkOut);

  record.checkOut = checkOut;
  record.hoursWorked = hoursWorked;
  if (checkOutLat !== undefined && checkOutLng !== undefined) {
    record.checkOutLocation = { lat: checkOutLat, lng: checkOutLng };
  }

  if (record.status !== "On Leave") {
    const calculatedStatus = determineAttendanceStatus(record.checkIn, Math.max(hoursWorked, 0.01));
    record.status = (calculatedStatus === "Absent" || !calculatedStatus)
      ? (resolveCheckInStatus(record.checkIn) || "Present")
      : calculatedStatus;
  }

  // Ensure workMode is correctly set on checkout record too
  if (isWFHDay) record.workMode = "WFH";

  if (workUpdate && typeof workUpdate === "string") {
    record.workUpdate = workUpdate.trim();
    record.remarks = workUpdate.trim();
  }

  await record.save();
  await record.populate("employee", "firstName lastName employeeId department");
  return record;
};

module.exports = {
  employeeCheckIn,
  employeeCheckOut,
};
