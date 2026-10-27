
const express = require("express");
const router = express.Router();
const {
    getAttendance, getTodaySummary, markAttendance,
    markBulkAttendance, updateAttendance, deleteAttendance,
    getEmployeeMonthlyReport, getMonthlyReport,
} = require("../controllers/admin/attendanceController");
const { checkIn, checkOut } = require("../controllers/employee/attendanceController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

router.get("/today/summary", protect, authorizeRoles("admin", "hr"), getTodaySummary);
router.get("/monthly-report", protect, authorizeRoles("admin", "hr"), getMonthlyReport);
router.get("/report/:employeeId", protect, authorizeRoles("admin", "hr", "employee"), getEmployeeMonthlyReport);
router.post("/check-in", protect, authorizeRoles("employee", "admin", "hr"), checkIn);
router.post("/check-out", protect, authorizeRoles("employee", "admin", "hr"), checkOut);
router.post("/bulk", protect, authorizeRoles("admin"), markBulkAttendance);
router.route("/")
    .get(protect, authorizeRoles("admin", "hr"), getAttendance)
    .post(protect, authorizeRoles("admin"), markAttendance);
router.route("/:id")
    .put(protect, authorizeRoles("admin"), updateAttendance)
    .delete(protect, authorizeRoles("admin"), deleteAttendance);

module.exports = router;
