// @ts-nocheck

const Attendance = require("../../models/Attendance");
const Employee   = require("../../models/Employee");
const {
  calculateHours,
  buildDateRangeForDay,
  buildDateRangeForMonth,
  summariseRecords,
  calculateWorkingDays,
} = require("../../utils/attendanceHelpers");
const { normalizeTime12 } = require("../../utils/attendanceTime");

// Automatically mark past attendance records as "Absent" if employee forgot to check out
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
  } catch (err) {
    console.error("resolveForgottenCheckouts error:", err);
  }
};

const getAttendance = async ({ date, employeeId, month, year }) => {
  await resolveForgottenCheckouts();
  const filter = {};

  if (date)          filter.date     = buildDateRangeForDay(date);
  if (month && year) filter.date     = buildDateRangeForMonth(parseInt(month), parseInt(year));
  if (employeeId)    filter.employee = employeeId;

  return await Attendance.find(filter)
    .populate("employee", "firstName lastName employeeId department designation avatar")
    .sort({ date: -1 });
};


// Get today's attendance summary for the admin dashboard
const getTodaySummary = async () => {
  await resolveForgottenCheckouts();
  const todayRange = buildDateRangeForDay(new Date().toISOString().split("T")[0]);

  const dateFilter = { date: todayRange };

  const [present, absent, onLeave, halfDay, late, totalEmployees] = await Promise.all([
    Attendance.countDocuments({ ...dateFilter, status: "Present"  }),
    Attendance.countDocuments({ ...dateFilter, status: "Absent"   }),
    Attendance.countDocuments({ ...dateFilter, status: "On Leave" }),
    Attendance.countDocuments({ ...dateFilter, status: "Half Day" }),
    Attendance.countDocuments({ ...dateFilter, status: "Late"     }),
    Employee.countDocuments({ status: "Active" }),
  ]);

  return {
    present,
    absent,
    onLeave,
    halfDay,
    late,
    totalEmployees,
    attendanceRate: totalEmployees > 0
      ? ((present / totalEmployees) * 100).toFixed(1)
      : 0,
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
    date:        new Date(date),
    status,
    checkIn:     normCheckIn,
    checkOut:    normCheckOut,
    hoursWorked: normCheckIn && normCheckOut ? calculateHours(normCheckIn, normCheckOut) : 0,
    leaveType:   leaveType  || "",
    remarks:     remarks    || "",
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
    date:     dateRange,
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
        employee:    r.employee,
        date:        new Date(date),
        status:      r.status    || "Present",
        checkIn:     normCheckIn,
        checkOut:    normCheckOut,
        hoursWorked: normCheckIn && normCheckOut ? calculateHours(normCheckIn, normCheckOut) : 0,
        leaveType:   r.leaveType || "",
        remarks:     r.remarks   || "",
      };
    });

  if (newRecords.length === 0) {
    return {
      result: [],
      message: `All ${records.length} employees already have attendance marked for this date`,
    };
  }

  const result  = await Attendance.insertMany(newRecords);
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
  await resolveForgottenCheckouts({ employee: employeeId });
  const m = parseInt(month) || new Date().getMonth() + 1;
  const y = parseInt(year)  || new Date().getFullYear();

  const records = await Attendance.find({
    employee: employeeId,
    date:     buildDateRangeForMonth(m, y),
  }).sort({ date: 1 });

  return {
    records,
    summary: summariseRecords(records),
  };
};

// ─── All-employees monthly attendance report (admin) ─────────────────────────
const getMonthlyReport = async ({ month, year, department }) => {
  await resolveForgottenCheckouts();
  const m = parseInt(month) || new Date().getMonth() + 1;
  const y = parseInt(year)  || new Date().getFullYear();

  const employeeFilter = { status: "Active" };
  if (department && department !== "All") employeeFilter.department = department;

  const employees = await Employee.find(employeeFilter)
    .select("firstName lastName employeeId department designation avatar");

  const dateRange   = buildDateRangeForMonth(m, y);
  const workingDays = calculateWorkingDays(m, y);

  // Single DB query for all attendance records in the month
  const employeeIds = employees.map((e) => e._id);
  const allRecords  = await Attendance.find({
    employee: { $in: employeeIds },
    date:     dateRange,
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
    const summary    = summariseRecords(empRecords);
    const rate       = workingDays > 0
      ? ((summary.present / workingDays) * 100).toFixed(1)
      : "0.0";
    return {
      employee: emp,
      summary:  { ...summary, workingDays, attendanceRate: rate },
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
    totalPresent:  report.reduce((s, r) => s + r.summary.present,  0),
    totalAbsent:   report.reduce((s, r) => s + r.summary.absent,   0),
    totalLate:     report.reduce((s, r) => s + r.summary.late,     0),
    totalOnLeave:  report.reduce((s, r) => s + r.summary.onLeave,  0),
    totalHalfDay:  report.reduce((s, r) => s + r.summary.halfDay,  0),
    totalHours:    report.reduce((s, r) => s + r.summary.totalHours, 0).toFixed(1),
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
};
