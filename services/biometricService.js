// @ts-nocheck
const Attendance = require("../models/Attendance");
const Employee = require("../models/Employee");
const Leave = require("../models/Leave");
const WFHRequest = require("../models/WFHRequest");
const CompanySetting = require("../models/CompanySetting");
const { calculateHours, buildDateRangeForDay } = require("../utils/attendanceHelpers");
const {
  resolveCheckInStatus,
  determineAttendanceStatus,
  normalizeTime12,
} = require("../utils/attendanceTime");

/**
 * Parse an ISO-like timestamp string (e.g. "2023-07-01T18:35:00" or "18:35:00")
 * into normalized 12-hour format "06:35 PM" without UTC timezone conversion drift.
 */
const parseTimeStringTo12 = (rawStr) => {
  if (!rawStr) return "";
  const str = String(rawStr).trim();

  // If already 12-hour e.g. "10:00 AM"
  if (/AM|PM/i.test(str)) {
    return normalizeTime12(str);
  }

  // Extract HH:mm from "YYYY-MM-DDTHH:mm:ss" or "HH:mm:ss"
  const timeMatch = str.match(/(?:T|\s|^)(\d{1,2}):(\d{2})/);
  if (!timeMatch) return "";

  let h = parseInt(timeMatch[1], 10);
  const m = timeMatch[2].padStart(2, "0");
  const period = h >= 12 ? "PM" : "AM";

  h = h % 12;
  if (h === 0) h = 12;

  return `${h}:${m} ${period}`;
};

/**
 * Fetch raw logs from NTtime / OnTime API 2 and synchronize into Attendance.
 */
const syncBiometricAttendance = async (options = {}) => {
  const company = await CompanySetting.findOne().lean();

  const apiUrl = options.apiUrl || company?.biometricApiUrl || process.env.BIOMETRIC_API_URL;
  const apiKey = options.apiKey || company?.biometricApiKey || process.env.BIOMETRIC_API_KEY;

  if (!apiUrl) {
    throw new Error("Biometric API URL is not configured in Company Settings or Environment");
  }

  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const startDate = options.startDate || todayStr;
  const endDate = options.endDate || startDate;

  // Build target URL for API 2
  let targetUrl = apiUrl.trim();
  if (!targetUrl.includes("/DataAPI/api/Attendance/EmployeeAttendance_PeriodWise")) {
    targetUrl = `${targetUrl.replace(/\/+$/, "")}/DataAPI/api/Attendance/EmployeeAttendance_PeriodWise`;
  }
  const separator = targetUrl.includes("?") ? "&" : "?";
  const requestUrl = `${targetUrl}${separator}StartDate=${encodeURIComponent(startDate)}&EndDate=${encodeURIComponent(endDate)}`;

  const headers = { Accept: "application/json" };
  if (apiKey) {
    headers["Authorization"] = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
    headers["x-api-key"] = apiKey;
  }

  const response = await fetch(requestUrl, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(30000), // 30 sec timeout
  });

  if (!response.ok) {
    throw new Error(`Biometric API request failed with status: ${response.status} ${response.statusText}`);
  }

  const result = await response.json();
  const rawList = Array.isArray(result) ? result : result?.Data || result?.data || [];

  if (!Array.isArray(rawList)) {
    return {
      success: true,
      message: "No biometric punch records received from API",
      synced: 0,
      skippedWFH: 0,
      skippedLeave: 0,
      unmatched: 0,
    };
  }

  // Pre-fetch all active employees mapped to biometric IDs
  const employees = await Employee.find({ status: { $ne: "Inactive" } })
    .select("_id firstName lastName employeeId biometricId")
    .lean();

  const bioMap = new Map();
  const empIdMap = new Map();
  employees.forEach((emp) => {
    if (emp.biometricId) {
      bioMap.set(String(emp.biometricId).trim(), emp);
    }
    if (emp.employeeId) {
      empIdMap.set(String(emp.employeeId).trim().toUpperCase(), emp);
      // Also match numeric portion e.g. "EMP002" -> "2"
      const numMatch = emp.employeeId.match(/\d+/);
      if (numMatch) {
        const plainNum = String(parseInt(numMatch[0], 10));
        if (!empIdMap.has(plainNum)) {
          empIdMap.set(plainNum, emp);
        }
      }
    }
  });

  // Pre-fetch active leaves & WFH records covering this date range
  const startDay = new Date(`${startDate}T00:00:00.000Z`);
  const endDay = new Date(`${endDate}T23:59:59.999Z`);

  const [approvedLeaves, approvedWFH] = await Promise.all([
    Leave.find({
      status: "Approved",
      startDate: { $lte: endDay },
      endDate: { $gte: startDay },
    }).lean(),
    WFHRequest.find({
      status: "Approved",
      startDate: { $lte: endDay },
      endDate: { $gte: startDay },
    }).lean(),
  ]);

  const leaveSet = new Set(approvedLeaves.map((l) => `${l.employee.toString()}`));
  const wfhSet = new Set(approvedWFH.map((w) => `${w.employee.toString()}`));

  let synced = 0;
  let skippedWFH = 0;
  let skippedLeave = 0;
  let unmatched = 0;

  for (const item of rawList) {
    // NTtime keys normalization (handles trailing spaces)
    const empIdKey = item.EMP_ID || item["EMP_ID "] || item.Card_Number || item.card_number;
    if (!empIdKey) continue;

    const keyStr = String(empIdKey).trim();
    const employee = bioMap.get(keyStr) || empIdMap.get(keyStr) || empIdMap.get(keyStr.toUpperCase());

    if (!employee) {
      unmatched++;
      continue;
    }

    const empIdStr = employee._id.toString();

    // Check if employee is on Approved WFH -> Never overwrite with in-office biometric sync!
    if (wfhSet.has(empIdStr) || company?.globalWFH) {
      skippedWFH++;
      continue;
    }

    // Check if employee is on Approved Leave -> Do not overwrite leave record
    if (leaveSet.has(empIdStr)) {
      skippedLeave++;
      continue;
    }

    // Determine target attendance date from record
    const rawDate = item.Attendance_Date || item.Punch_Date || startDate;
    const dateStr = String(rawDate).split("T")[0];
    const targetDateRange = buildDateRangeForDay(dateStr);

    const rawInTime = item.In_Time || item.Punch_Date;
    const rawOutTime = item.Out_Time;

    const checkIn = parseTimeStringTo12(rawInTime);
    let checkOut = parseTimeStringTo12(rawOutTime);

    // If Out_Time is identical to In_Time (only single punch recorded so far)
    if (checkIn && checkOut && checkIn === checkOut) {
      checkOut = "";
    }

    let hoursWorked = 0;
    let status = "Present";

    if (checkIn && checkOut) {
      hoursWorked = calculateHours(checkIn, checkOut);
      status = determineAttendanceStatus(checkIn, hoursWorked);
    } else if (checkIn) {
      status = resolveCheckInStatus(checkIn);
    }

    const transactionId = item["Transaction_ID "] || item.Transaction_ID || item.transaction_id || "";
    const deviceCode = item.Device_Code || item.device_code || "";

    // Check existing attendance record for today
    let record = await Attendance.findOne({
      employee: employee._id,
      date: targetDateRange,
    });

    if (record) {
      // If manual WFH was logged, do not overwrite
      if (record.workMode === "WFH") {
        skippedWFH++;
        continue;
      }
      if (record.status === "On Leave") {
        skippedLeave++;
        continue;
      }

      record.checkIn = checkIn || record.checkIn;
      if (checkOut) {
        record.checkOut = checkOut;
        record.hoursWorked = hoursWorked;
        record.status = status;
      } else if (!record.checkOut) {
        record.status = status;
      }

      record.punchSource = "Biometric";
      record.workMode = "Office";
      record.biometricRaw = {
        transactionId: String(transactionId),
        deviceCode: String(deviceCode),
        inTime: rawInTime ? new Date(rawInTime) : null,
        outTime: rawOutTime ? new Date(rawOutTime) : null,
      };

      await record.save();
    } else {
      await Attendance.create({
        employee: employee._id,
        date: new Date(dateStr),
        checkIn: checkIn || "",
        checkOut: checkOut || "",
        hoursWorked,
        status,
        workMode: "Office",
        punchSource: "Biometric",
        biometricRaw: {
          transactionId: String(transactionId),
          deviceCode: String(deviceCode),
          inTime: rawInTime ? new Date(rawInTime) : null,
          outTime: rawOutTime ? new Date(rawOutTime) : null,
        },
      });
    }

    synced++;
  }

  return {
    success: true,
    totalRecords: rawList.length,
    synced,
    skippedWFH,
    skippedLeave,
    unmatched,
    startDate,
    endDate,
  };
};

/**
 * Process a batch of raw punch logs (from FKAttend SDK or direct socket push)
 * e.g. [{ EnrollNo: 4, DateTime: "2026/11/12 12:05:00" }, ...]
 */
const processRawPunches = async (punches = []) => {
  if (!Array.isArray(punches) || punches.length === 0) {
    return { success: true, message: "No punches to process", synced: 0 };
  }

  // Group punches by EnrollNo and Date (YYYY-MM-DD)
  const grouped = new Map();
  for (const p of punches) {
    const enrollNo = p.EnrollNo || p.enrollNo || p.EMP_ID || p.empId || p.card_number;
    const rawTime = p.DateTime || p.dateTime || p.date_time || p.Punch_Date || p.punchTime;
    if (!enrollNo || !rawTime) continue;

    const normalizedDateStr = String(rawTime).replace(/\//g, "-").split("T")[0].split(" ")[0];
    const key = `${String(enrollNo).trim()}_${normalizedDateStr}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        EMP_ID: String(enrollNo).trim(),
        Attendance_Date: normalizedDateStr,
        punches: [],
      });
    }

    const item = grouped.get(key);
    item.punches.push(new Date(String(rawTime).replace(/-/g, "/")));
  }

  // Convert grouped punches into In_Time and Out_Time
  const processedList = [];
  for (const item of grouped.values()) {
    item.punches.sort((a, b) => a.getTime() - b.getTime());
    const first = item.punches[0];
    const last = item.punches[item.punches.length - 1];

    const inTimeStr = first.toISOString();
    const outTimeStr = item.punches.length > 1 ? last.toISOString() : null;

    processedList.push({
      EMP_ID: item.EMP_ID,
      Attendance_Date: item.Attendance_Date,
      In_Time: inTimeStr,
      Out_Time: outTimeStr,
    });
  }

  // Now process with standard logic
  const employees = await Employee.find({ status: { $ne: "Inactive" } })
    .select("_id firstName lastName employeeId biometricId")
    .lean();

  const bioMap = new Map();
  const empIdMap = new Map();
  employees.forEach((emp) => {
    if (emp.biometricId) {
      bioMap.set(String(emp.biometricId).trim(), emp);
    }
    if (emp.employeeId) {
      empIdMap.set(String(emp.employeeId).trim().toUpperCase(), emp);
      const numMatch = emp.employeeId.match(/\d+/);
      if (numMatch) {
        const plainNum = String(parseInt(numMatch[0], 10));
        if (!empIdMap.has(plainNum)) {
          empIdMap.set(plainNum, emp);
        }
      }
    }
  });

  const company = await CompanySetting.findOne().lean();
  let synced = 0;
  let skippedWFH = 0;
  let skippedLeave = 0;
  let unmatched = 0;

  for (const item of processedList) {
    const employee = bioMap.get(item.EMP_ID) || empIdMap.get(item.EMP_ID);
    if (!employee) {
      unmatched++;
      continue;
    }

    const empIdStr = employee._id.toString();
    const targetDateRange = buildDateRangeForDay(item.Attendance_Date);

    // Check approved WFH / Leave
    const startDay = new Date(`${item.Attendance_Date}T00:00:00.000Z`);
    const endDay = new Date(`${item.Attendance_Date}T23:59:59.999Z`);

    const [hasLeave, hasWFH] = await Promise.all([
      Leave.findOne({
        employee: employee._id,
        status: "Approved",
        startDate: { $lte: endDay },
        endDate: { $gte: startDay },
      }).lean(),
      WFHRequest.findOne({
        employee: employee._id,
        status: "Approved",
        startDate: { $lte: endDay },
        endDate: { $gte: startDay },
      }).lean(),
    ]);

    if (hasWFH || company?.globalWFH) {
      skippedWFH++;
      continue;
    }
    if (hasLeave) {
      skippedLeave++;
      continue;
    }

    const checkIn = parseTimeStringTo12(item.In_Time);
    let checkOut = parseTimeStringTo12(item.Out_Time);

    if (checkIn && checkOut && checkIn === checkOut) {
      checkOut = "";
    }

    let hoursWorked = 0;
    let status = "Present";

    if (checkIn && checkOut) {
      hoursWorked = calculateHours(checkIn, checkOut);
      status = determineAttendanceStatus(checkIn, hoursWorked);
    } else if (checkIn) {
      status = resolveCheckInStatus(checkIn);
    }

    let record = await Attendance.findOne({
      employee: employee._id,
      date: targetDateRange,
    });

    if (record) {
      if (record.workMode === "WFH") {
        skippedWFH++;
        continue;
      }
      if (record.status === "On Leave") {
        skippedLeave++;
        continue;
      }

      record.checkIn = checkIn || record.checkIn;
      if (checkOut) {
        record.checkOut = checkOut;
        record.hoursWorked = hoursWorked;
        record.status = status;
      } else if (!record.checkOut) {
        record.status = status;
      }
      record.punchSource = "Biometric";
      record.workMode = "Office";
      await record.save();
    } else {
      await Attendance.create({
        employee: employee._id,
        date: new Date(item.Attendance_Date),
        checkIn: checkIn || "",
        checkOut: checkOut || "",
        hoursWorked,
        status,
        workMode: "Office",
        punchSource: "Biometric",
      });
    }

    synced++;
  }

  return {
    success: true,
    totalPunches: punches.length,
    distinctDays: processedList.length,
    synced,
    skippedWFH,
    skippedLeave,
    unmatched,
  };
};

module.exports = {
  syncBiometricAttendance,
  processRawPunches,
  parseTimeStringTo12,
};

