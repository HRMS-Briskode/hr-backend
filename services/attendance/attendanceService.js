// @ts-nocheck

const Attendance = require("../../models/Attendance");
const Employee = require("../../models/Employee");
const Leave = require("../../models/Leave");
const Holiday = require("../../models/Holiday");
const {
  calculateHours,
  buildDateRangeForDay,
  buildDateRangeForMonth,
  summariseRecords,
  calculateWorkingDays,
} = require("../../utils/attendanceHelpers");
const { normalizeTime12, determineAttendanceStatus } = require("../../utils/attendanceTime");
const { syncLeaveAttendance } = require("../leaveService");

// Automatically mark past attendance records as "Absent" if employee forgot to check out,
// and ensure hoursWorked matches appropriate status (Half Day / Full Day / Absent)
const resolveForgottenCheckouts = async (additionalFilter = {}) => {
  try {
    const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const startOfToday = new Date(`${todayStr}T00:00:00.000Z`);

    await Attendance.updateMany(
      {
        date: { $lt: startOfToday },
        checkIn: { $nin: ["", null] },
        $or: [
          { checkOut: { $in: ["", null] } },
          { checkOut: { $exists: false } },
        ],
        status: { $nin: ["Absent", "On Leave"] },
        ...additionalFilter,
      },
      {
        $set: {
          status: "Absent",
          hoursWorked: 0,
          remarks: "Absent: Did not check out",
        },
      }
    );

    // Re-evaluate past records with hoursWorked to ensure correct status (Half Day vs Present vs Late)
    const completedRecords = await Attendance.find({
      hoursWorked: { $gt: 0 },
      checkIn: { $nin: ["", null] },
      checkOut: { $nin: ["", null] },
      status: { $nin: ["On Leave"] },
      ...additionalFilter,
    });
    for (const rec of completedRecords) {
      const correctStatus = determineAttendanceStatus(rec.checkIn, rec.hoursWorked);
      if (rec.status !== correctStatus) {
        rec.status = correctStatus;
        await rec.save();
      }
    }
  } catch (err) {
    console.error("resolveForgottenCheckouts error:", err);
  }
};

// Sync all approved leaves for the given month/year and employee
const syncApprovedLeaves = async ({ employee, month, year } = {}) => {
  try {
    const filter = { status: "Approved" };
    if (employee) filter.employee = employee;

    if (month && year) {
      const m = parseInt(month);
      const y = parseInt(year);
      const startOfMonth = new Date(y, m - 1, 1);
      const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);
      filter.$or = [
        { startDate: { $gte: startOfMonth, $lte: endOfMonth } },
        { endDate: { $gte: startOfMonth, $lte: endOfMonth } },
        { startDate: { $lte: startOfMonth }, endDate: { $gte: endOfMonth } },
      ];
    }

    const leaves = await Leave.find(filter);
    for (const leave of leaves) {
      await syncLeaveAttendance(leave, "Approved");
    }
  } catch (err) {
    console.error("syncApprovedLeaves error:", err);
  }
};

// Automatically populate "Absent" records for past working days without check-in
const resolvePastAbsents = async (filter = {}) => {
  try {
    const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const empFilter = { status: "Active" };
    if (filter.employee) empFilter._id = filter.employee;
    const employees = await Employee.find(empFilter);

    const holidays = await Holiday.find({ isApproved: true });
    const holidayDates = new Set();
    holidays.forEach((h) => {
      const hStart = new Date(h.date);
      const hEnd = h.endDate ? new Date(h.endDate) : hStart;
      for (let d = new Date(hStart); d <= hEnd; d.setDate(d.getDate() + 1)) {
        holidayDates.add(d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
      }
    });

    const m = filter.month ? parseInt(filter.month) : new Date().getMonth() + 1;
    const y = filter.year ? parseInt(filter.year) : new Date().getFullYear();

    const monthStart = new Date(y, m - 1, 1);
    const monthEnd = new Date(y, m, 0);

    const cutoffDate = monthEnd < todayDate ? monthEnd : new Date(todayDate.getTime() - 86400000);
    if (monthStart > cutoffDate) return;

    for (const emp of employees) {
      const empJoinDate = emp.joiningDate ? new Date(emp.joiningDate) : monthStart;
      const empJoinStr = empJoinDate.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const joinStart = new Date(`${empJoinStr}T00:00:00.000Z`);
      const effectiveStart = monthStart > joinStart ? monthStart : joinStart;

      if (effectiveStart > cutoffDate) continue;

      const existingRecords = await Attendance.find({
        employee: emp._id,
        date: {
          $gte: monthStart,
          $lte: new Date(`${cutoffDate.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}T23:59:59.999Z`),
        },
      });

      const recordedDays = new Set(
        existingRecords
          .map((r) => (r.date ? new Date(r.date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : null))
          .filter(Boolean)
      );

      const absentDocsToInsert = [];
      for (let d = new Date(effectiveStart); d <= cutoffDate; d.setDate(d.getDate() + 1)) {
        const dStr = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const dayOfWeek = new Date(`${dStr}T12:00:00Z`).getUTCDay();

        if (dayOfWeek === 0) continue; // Sunday
        if (holidayDates.has(dStr)) continue; // Holiday
        if (recordedDays.has(dStr)) continue; // Already marked/attended

        absentDocsToInsert.push({
          employee: emp._id,
          date: new Date(`${dStr}T00:00:00.000Z`),
          status: "Absent",
          hoursWorked: 0,
          checkIn: "",
          checkOut: "",
          remarks: "Absent: Did not check in",
        });
      }

      if (absentDocsToInsert.length > 0) {
        try {
          await Attendance.insertMany(absentDocsToInsert, { ordered: false });
        } catch (insertErr) {
          // ignore duplicate key errors if inserted concurrently
        }
      }
    }
  } catch (err) {
    console.error("resolvePastAbsents error:", err);
  }
};

// Ensure all active employees have attendance entries (e.g. Absent if not checked in) for a given date
const ensureDailyAttendanceForDate = async (dateStr) => {
  try {
    const cleanDate = typeof dateStr === "string" && dateStr.includes("T") ? dateStr.split("T")[0] : String(dateStr);
    const dayDate = new Date(`${cleanDate}T00:00:00.000Z`);
    const dayOfWeek = new Date(`${cleanDate}T12:00:00Z`).getUTCDay();

    // Sundays are off
    if (dayOfWeek === 0) return;

    // Check holidays
    const holidays = await Holiday.find({ isApproved: true });
    const isHoliday = holidays.some((h) => {
      const hStart = new Date(h.date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const hEnd = h.endDate ? new Date(h.endDate) : hStart;
      const hEndStr = new Date(hEnd).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      return cleanDate >= hStart && cleanDate <= hEndStr;
    });
    if (isHoliday) return;

    // Sync any approved leaves for that period
    const parts = cleanDate.split("-");
    if (parts.length === 3) {
      await syncApprovedLeaves({ month: parts[1], year: parts[0] });
    }

    const activeEmployees = await Employee.find({
      status: "Active",
      $or: [
        { joiningDate: { $lte: new Date(`${cleanDate}T23:59:59.999Z`) } },
        { joiningDate: { $exists: false } },
        { joiningDate: null },
      ],
    });

    const dayRange = buildDateRangeForDay(cleanDate);
    const existingRecords = await Attendance.find({ date: dayRange });
    const recordedIds = new Set(existingRecords.map((r) => r.employee.toString()));

    const absentDocs = [];
    for (const emp of activeEmployees) {
      if (!recordedIds.has(emp._id.toString())) {
        absentDocs.push({
          employee: emp._id,
          date: dayDate,
          status: "Absent",
          hoursWorked: 0,
          checkIn: "",
          checkOut: "",
          remarks: "Absent: Did not check in",
        });
      }
    }

    if (absentDocs.length > 0) {
      try {
        await Attendance.insertMany(absentDocs, { ordered: false });
      } catch (err) {
        // ignore duplicate keys if parallel
      }
    }
  } catch (err) {
    console.error("ensureDailyAttendanceForDate error:", err);
  }
};

const getAttendance = async ({ date, employeeId, month, year }) => {
  await resolveForgottenCheckouts();
  const filter = {};

  if (date) {
    filter.date = buildDateRangeForDay(date);
    if (!employeeId) {
      await ensureDailyAttendanceForDate(date);
    }
  }
  if (month && year) {
    filter.date = buildDateRangeForMonth(parseInt(month), parseInt(year));
    await resolvePastAbsents({ month, year, employee: employeeId });
  }
  if (employeeId) filter.employee = employeeId;

  // Clean up any stale pre-filled "Absent" remarks for records that have checked in or are not absent
  await Attendance.updateMany(
    {
      $or: [{ checkIn: { $nin: ["", null] } }, { status: { $ne: "Absent" } }],
      remarks: { $regex: /absent/i },
    },
    { $set: { remarks: "" } }
  );

  const records = await Attendance.find(filter)
    .populate("employee", "firstName lastName employeeId department designation avatar")
    .sort({ date: -1 });

  if (date) {
    const statusOrder = { Present: 1, Late: 2, "Half Day": 3, "On Leave": 4, Absent: 5 };
    records.sort((a, b) => {
      const orderA = statusOrder[a.status] || 99;
      const orderB = statusOrder[b.status] || 99;
      if (orderA !== orderB) return orderA - orderB;
      const nameA = `${a.employee?.firstName || ""} ${a.employee?.lastName || ""}`.toLowerCase();
      const nameB = `${b.employee?.firstName || ""} ${b.employee?.lastName || ""}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }

  return records;
};


// Get today's attendance summary for the admin dashboard
const getTodaySummary = async () => {
  await resolveForgottenCheckouts();
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  await ensureDailyAttendanceForDate(todayStr);

  const todayRange = buildDateRangeForDay(todayStr);
  const dateFilter = { date: todayRange };

  const [present, absent, onLeave, halfDay, late, totalEmployees] = await Promise.all([
    Attendance.countDocuments({ ...dateFilter, status: "Present" }),
    Attendance.countDocuments({ ...dateFilter, status: "Absent" }),
    Attendance.countDocuments({ ...dateFilter, status: "On Leave" }),
    Attendance.countDocuments({ ...dateFilter, status: "Half Day" }),
    Attendance.countDocuments({ ...dateFilter, status: "Late" }),
    Employee.countDocuments({ status: "Active" }),
  ]);

  const attendingCount = present + late + halfDay;

  return {
    present,
    absent,
    onLeave,
    halfDay,
    late,
    totalEmployees,
    attendanceRate: totalEmployees > 0
      ? ((attendingCount / totalEmployees) * 100).toFixed(1)
      : "0.0",
  };
};

// Mark attendance for a single employee
const markAttendance = async (body) => {
  const { employee, date, status, checkIn, checkOut, leaveType, remarks } = body;

  if (!employee || !date || !status) {
    const err = new Error("Employee, date and status are required");
    err.statusCode = 400;
    throw err;
  }

  const employeeExists = await Employee.findById(employee);
  if (!employeeExists) {
    const err = new Error("Employee not found");
    err.statusCode = 404;
    throw err;
  }

  const normCheckIn = normalizeTime12(checkIn);
  const normCheckOut = normalizeTime12(checkOut);

  const record = await Attendance.create({
    employee,
    date: new Date(date),
    status,
    checkIn: normCheckIn,
    checkOut: normCheckOut,
    hoursWorked: normCheckIn && normCheckOut ? calculateHours(normCheckIn, normCheckOut) : 0,
    leaveType: leaveType || "",
    remarks: remarks || "",
  });

  await record.populate("employee", "firstName lastName employeeId department");
  return record;
};

// Bulk mark attendance — skips employees already marked
const markBulkAttendance = async ({ date, records }) => {
  if (!date || !records?.length) {
    const err = new Error("Date and records array are required");
    err.statusCode = 400;
    throw err;
  }

  const dateRange = buildDateRangeForDay(date);

  // Find employees already marked for this date
  const existing = await Attendance.find({
    date: dateRange,
    employee: { $in: records.map((r) => r.employee) },
  }).select("employee");

  const alreadyMarked = new Set(existing.map((r) => r.employee.toString()));

  // Only process employees not yet marked
  const newRecords = records
    .filter((r) => !alreadyMarked.has(r.employee.toString()))
    .map((r) => {
      const normCheckIn = normalizeTime12(r.checkIn);
      const normCheckOut = normalizeTime12(r.checkOut);
      return {
        employee: r.employee,
        date: new Date(date),
        status: r.status || "Present",
        checkIn: normCheckIn,
        checkOut: normCheckOut,
        hoursWorked: normCheckIn && normCheckOut ? calculateHours(normCheckIn, normCheckOut) : 0,
        leaveType: r.leaveType || "",
        remarks: r.remarks || "",
      };
    });

  if (newRecords.length === 0) {
    return {
      result: [],
      message: `All ${records.length} employees already have attendance marked for this date`,
    };
  }

  const result = await Attendance.insertMany(newRecords);
  const skipped = records.length - newRecords.length;

  return {
    result,
    message: skipped > 0
      ? `${result.length} marked, ${skipped} already had attendance`
      : `All ${result.length} employees marked successfully!`,
  };
};


// Update an attendance record
const updateAttendance = async (id, body) => {
  const { status, checkIn, checkOut, leaveType, remarks } = body;

  const recordToUpdate = await Attendance.findById(id);
  if (!recordToUpdate) {
    const err = new Error("Attendance record not found");
    err.statusCode = 404;
    throw err;
  }

  // Ensure we have consistent time formats for calculation
  const timeIn = checkIn || recordToUpdate.checkIn;
  const timeOut = checkOut || recordToUpdate.checkOut;

  const normCheckIn = normalizeTime12(timeIn);
  const normCheckOut = normalizeTime12(timeOut);

  const updatedData = {
    status: status || recordToUpdate.status,
    checkIn: normCheckIn,
    checkOut: normCheckOut,
    hoursWorked: normCheckIn && normCheckOut ? calculateHours(normCheckIn, normCheckOut) : recordToUpdate.hoursWorked,
    leaveType: leaveType || recordToUpdate.leaveType,
    remarks: remarks || recordToUpdate.remarks,
  };

  const record = await Attendance.findByIdAndUpdate(
    id,
    updatedData,
    { new: true, runValidators: true }
  ).populate("employee", "firstName lastName employeeId department");

  return record;
};

// Delete an attendance record
const deleteAttendance = async (id) => {
  const record = await Attendance.findByIdAndDelete(id);

  if (!record) {
    const err = new Error("Attendance record not found");
    err.statusCode = 404;
    throw err;
  }
};

// Get monthly report for one employee
const getEmployeeMonthlyReport = async (employeeId, { month, year }) => {
  const m = parseInt(month) || new Date().getMonth() + 1;
  const y = parseInt(year) || new Date().getFullYear();

  await resolveForgottenCheckouts({ employee: employeeId });
  await syncApprovedLeaves({ employee: employeeId, month: m, year: y });
  await resolvePastAbsents({ employee: employeeId, month: m, year: y });

  const records = await Attendance.find({
    employee: employeeId,
    date: buildDateRangeForMonth(m, y),
  }).sort({ date: -1 });

  return {
    records,
    summary: summariseRecords(records),
  };
};

// ─── All-employees monthly attendance report (admin) ─────────────────────────
const getMonthlyReport = async ({ month, year, department }) => {
  const m = parseInt(month) || new Date().getMonth() + 1;
  const y = parseInt(year) || new Date().getFullYear();

  await resolveForgottenCheckouts();
  await syncApprovedLeaves({ month: m, year: y });
  await resolvePastAbsents({ month: m, year: y });

  const employeeFilter = { status: "Active" };
  if (department && department !== "All") employeeFilter.department = department;

  const employees = await Employee.find(employeeFilter)
    .select("firstName lastName employeeId department designation avatar");

  const dateRange = buildDateRangeForMonth(m, y);
  const workingDays = calculateWorkingDays(m, y);

  // Single DB query for all attendance records in the month
  const employeeIds = employees.map((e) => e._id);
  const allRecords = await Attendance.find({
    employee: { $in: employeeIds },
    date: dateRange,
  }).sort({ date: 1 });

  // Group records by employee id
  const recordsByEmployee = {};
  for (const rec of allRecords) {
    const empId = rec.employee?.toString();
    if (!empId) continue;
    if (!recordsByEmployee[empId]) recordsByEmployee[empId] = [];
    recordsByEmployee[empId].push(rec);
  }

  // Build per-employee entries
  const report = employees.map((emp) => {
    const empRecords = recordsByEmployee[emp._id.toString()] || [];
    const summary = summariseRecords(empRecords);
    const rate = workingDays > 0
      ? ((summary.present / workingDays) * 100).toFixed(1)
      : "0.0";
    return {
      employee: emp,
      summary: { ...summary, workingDays, attendanceRate: rate },
      dailyRecords: empRecords,
    };
  });

  // Org-level aggregates
  const totalEmployees = employees.length;
  const orgSummary = {
    totalEmployees,
    workingDays,
    avgAttendanceRate: totalEmployees > 0
      ? (report.reduce((s, r) => s + parseFloat(r.summary.attendanceRate), 0) / totalEmployees).toFixed(1)
      : "0.0",
    totalPresent: report.reduce((s, r) => s + r.summary.present, 0),
    totalAbsent: report.reduce((s, r) => s + r.summary.absent, 0),
    totalLate: report.reduce((s, r) => s + r.summary.late, 0),
    totalOnLeave: report.reduce((s, r) => s + r.summary.onLeave, 0),
    totalHalfDay: report.reduce((s, r) => s + r.summary.halfDay, 0),
    totalHours: report.reduce((s, r) => s + r.summary.totalHours, 0).toFixed(1),
  };

  return { month: m, year: y, orgSummary, report };
};

module.exports = {
  getAttendance,
  getTodaySummary,
  markAttendance,
  markBulkAttendance,
  updateAttendance,
  deleteAttendance,
  getEmployeeMonthlyReport,
  getMonthlyReport,
  resolveForgottenCheckouts,
  resolvePastAbsents,
  syncApprovedLeaves,
};
