// @ts-nocheck
// hr-backend/seed/seedEmployee.js
// ─────────────────────────────────────────────────────────────
// Run this to create complete demo Admin & Employee users with
// profiles, leaves, tasks, announcements, payroll,
// performance reviews, and work-from-home requests.
//
// Usage:
//   cd hr-backend
//   node seed/seedEmployee.js
// ─────────────────────────────────────────────────────────────

const mongoose = require("mongoose");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const User = require("../models/User");
const Employee = require("../models/Employee");
const Leave = require("../models/Leave");
const Task = require("../models/Task");
const Holiday = require("../models/Holiday");
const Announcement = require("../models/Announcement");
const Payroll = require("../models/Payroll");
const Performance = require("../models/Performance");
const WFHRequest = require("../models/WFHRequest");

const seedData = async () => {
    try {
        const mongoUri = process.env.MONGO_URI || "mongodb://localhost:27017/hrms";
        console.log(`⏳ Connecting to MongoDB at ${mongoUri}...`);
        await mongoose.connect(mongoUri);
        console.log("✅ Connected to MongoDB");

        // ─── 1. Create or Find Admin User ───────────────────────────────
        let adminUser = await User.findOne({ email: "admin@hr.com" });
        if (!adminUser) {
            adminUser = await User.create({
                name: "Admin Manager",
                email: "admin@hr.com",
                password: "admin123",
                role: "admin",
            });
            console.log("✅ Created Admin User: admin@hr.com / admin123");
        } else {
            console.log("ℹ️ Admin User already exists: admin@hr.com");
        }

        // ─── 2. Create or Find Employee Profiles & Users ────────────────
        const employeeDataList = [
            {
                email: "emp@gmail.com",
                password: "emp123",
                firstName: "Alex",
                lastName: "Johnson",
                phone: "+91 9876543210",
                dateOfBirth: new Date("1995-05-20"),
                department: "Engineering",
                designation: "Senior Software Engineer",
                salary: 65000,
                gender: "Male",
                employmentType: "Full-Time",
                joiningDate: new Date("2023-01-15"),
                address: "42 Tech Park Avenue, Cyber City",
                bankInfo: {
                    bankName: "HDFC Bank",
                    accountNumber: "50100432109876",
                    ifscCode: "HDFC0001234",
                    panNumber: "ABCDE1234F",
                },
            },
            {
                email: "employee@hr.com",
                password: "employee123",
                firstName: "Sarah",
                lastName: "Miller",
                phone: "+91 9876543211",
                dateOfBirth: new Date("1997-08-14"),
                department: "Design",
                designation: "UI/UX Designer",
                salary: 55000,
                gender: "Female",
                employmentType: "Full-Time",
                joiningDate: new Date("2023-06-01"),
                address: "18 Innovation Blvd, Downtown",
                bankInfo: {
                    bankName: "ICICI Bank",
                    accountNumber: "60200543219876",
                    ifscCode: "ICIC0005678",
                    panNumber: "VWXYZ5678G",
                },
            },
            {
                email: "suchetapriyadarshini800@gmail.com",
                password: "password123",
                firstName: "Sucheta",
                lastName: "Priyadarsini",
                phone: "7749919541",
                dateOfBirth: new Date("2002-04-01"),
                department: "Engineering",
                designation: "Mobile App Developer",
                salary: 60000,
                gender: "Female",
                employmentType: "Full-Time",
                joiningDate: new Date("2026-09-01"),
                address: "Sailaishree Vihar, Pin-751024, Bhubaneswar",
                bankInfo: {
                    bankName: "State Bank of India",
                    accountNumber: "30100432109876",
                    ifscCode: "SBIN0001234",
                    panNumber: "ABCDE1234F",
                },
            }
        ];

        const seededEmployees = [];

        for (const data of employeeDataList) {
            let employee = await Employee.findOne({ email: data.email });
            if (!employee) {
                employee = await Employee.create({
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    phone: data.phone,
                    dateOfBirth: data.dateOfBirth,
                    department: data.department,
                    designation: data.designation,
                    salary: data.salary,
                    gender: data.gender,
                    employmentType: data.employmentType,
                    joiningDate: data.joiningDate,
                    address: data.address,
                    bankInfo: data.bankInfo,
                    status: "Active",
                });
                console.log(`✅ Created Employee Profile: ${employee.firstName} ${employee.lastName} (${employee.employeeId})`);
            } else {
                let updated = false;
                if (!employee.dateOfBirth && data.dateOfBirth) {
                    employee.dateOfBirth = data.dateOfBirth;
                    updated = true;
                }
                if (!employee.address && data.address) {
                    employee.address = data.address;
                    updated = true;
                }
                if (!employee.gender && data.gender) {
                    employee.gender = data.gender;
                    updated = true;
                }
                if (updated) await employee.save();
                console.log(`ℹ️ Employee Profile already exists: ${employee.email}`);
            }

            seededEmployees.push(employee);

            let user = await User.findOne({ email: data.email });
            if (!user) {
                user = await User.create({
                    name: `${data.firstName} ${data.lastName}`,
                    email: data.email,
                    password: data.password,
                    role: "employee",
                    employee: employee._id,
                });
                console.log(`✅ Created User Login: ${data.email} / ${data.password} (Role: employee)`);
            } else {
                if (!user.employee) {
                    user.employee = employee._id;
                    await user.save();
                }
                console.log(`ℹ️ User Login already exists: ${data.email}`);
            }
        }

        // ─── 3. Seed Attendance, Leaves, Tasks, WFH, Payroll & Performance for all Employees ───
        const currentYear = new Date().getFullYear();
        const today = new Date();

        for (const emp of seededEmployees) {
            // Leaves
            const existingLeaves = await Leave.countDocuments({ employee: emp._id });
            if (existingLeaves === 0) {
                const startDate = new Date();
                startDate.setDate(startDate.getDate() + 5);
                const endDate = new Date(startDate);
                endDate.setDate(startDate.getDate() + 2);

                await Leave.create([
                    {
                        employee: emp._id,
                        leaveType: "Casual Leave",
                        startDate: startDate,
                        endDate: endDate,
                        numberOfDays: 2,
                        reason: "Attending family function",
                        status: "Approved",
                    },
                    {
                        employee: emp._id,
                        leaveType: "Sick Leave",
                        startDate: new Date(Date.now() - 10 * 24 * 60 * 60
                         * 1000),
                        endDate: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000),
                        numberOfDays: 1,
                        reason: "Viral fever and rest",
                        status: "Approved",
                    }
                ]);
                console.log(`✅ Seeded sample leave records for ${emp.firstName}`);
            }

            // Tasks
            const existingTasks = await Task.countDocuments({ employee: emp._id });
            if (existingTasks === 0) {
                await Task.create([
                    {
                        employee: emp._id,
                        assignedBy: adminUser._id,
                        date: new Date(),
                        title: "Refactor Frontend API Integration",
                        assignedTime: "10:00 AM",
                        expectedTime: "04:00 PM",
                        status: "In Progress",
                        updates: [
                            {
                                message: "Removed all mock data and connected to backend",
                                status: "In Progress",
                                updatedBy: emp._id,
                                updatedByRole: "employee",
                            }
                        ]
                    },
                    {
                        employee: emp._id,
                        assignedBy: adminUser._id,
                        date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
                        title: "Review Attendance and Leave Modules",
                        assignedTime: "11:00 AM",
                        expectedTime: "02:00 PM",
                        status: "Completed",
                        updates: [
                            {
                                message: "Finished review and verified backend synchronization",
                                status: "Completed",
                                updatedBy: emp._id,
                                updatedByRole: "employee",
                            }
                        ]
                    }
                ]);
                console.log(`✅ Seeded sample tasks for ${emp.firstName}`);
            }

            // WFH Requests
            const existingWFH = await WFHRequest.countDocuments({ employee: emp._id });
            if (existingWFH === 0) {
                const wfhStart = new Date();
                wfhStart.setDate(wfhStart.getDate() - 3);
                const wfhEnd = new Date(wfhStart);
                wfhEnd.setDate(wfhStart.getDate() + 1);

                await WFHRequest.create([
                    {
                        employee: emp._id,
                        startDate: wfhStart,
                        endDate: wfhEnd,
                        numberOfDays: 2,
                        reason: "Home internet and workstation maintenance",
                        status: "Approved",
                        managerNotes: "Approved. Please ensure availability during core business hours.",
                        approvedBy: adminUser._id,
                    },
                    {
                        employee: emp._id,
                        startDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
                        endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
                        numberOfDays: 2,
                        reason: "Residential plumbing and repair works",
                        status: "Pending",
                    }
                ]);
                console.log(`✅ Seeded sample WFH requests for ${emp.firstName}`);
            }

            // Payroll Records
            const payrollCount = await Payroll.countDocuments({ employee: emp._id });
            if (payrollCount === 0) {
                const basicSalary = emp.salary ? Math.round(emp.salary * 0.6) : 36000;
                const hraSalary = emp.salary ? Math.round(emp.salary * 0.25) : 15000;
                const payrollRecords = [
                    {
                        month: 8,
                        year: currentYear,
                        attendance: { workingDays: 26, presentDays: 26, lopDays: 0 },
                        earnings: { basic: basicSalary, hra: hraSalary, bonus: 0 },
                        deductions: { pf: 1800, esi: 0, ptax: 200, leaveDeduction: 0 },
                        payment: { status: "Paid", mode: "Bank Transfer", date: new Date(`${currentYear}-08-31`) },
                    },
                    {
                        month: 9,
                        year: currentYear,
                        attendance: { workingDays: 26, presentDays: 25, lopDays: 1 },
                        earnings: { basic: basicSalary, hra: hraSalary, bonus: 2000 },
                        deductions: { pf: 1800, esi: 0, ptax: 200, leaveDeduction: 1538 },
                        payment: { status: "Paid", mode: "Bank Transfer", date: new Date(`${currentYear}-09-30`) },
                    },
                    {
                        month: 10,
                        year: currentYear,
                        attendance: { workingDays: 26, presentDays: 26, lopDays: 0 },
                        earnings: { basic: basicSalary, hra: hraSalary, bonus: 5000 },
                        deductions: { pf: 1800, esi: 0, ptax: 200, leaveDeduction: 0 },
                        payment: { status: "Paid", mode: "Bank Transfer", date: new Date(`${currentYear}-10-31`) },
                    },
                    {
                        month: 11,
                        year: currentYear,
                        attendance: { workingDays: 26, presentDays: 24, lopDays: 2 },
                        earnings: { basic: basicSalary, hra: hraSalary, bonus: 0 },
                        deductions: { pf: 1800, esi: 0, ptax: 200, leaveDeduction: 3076 },
                        payment: { status: "Processed", mode: "Bank Transfer", date: new Date(`${currentYear}-11-30`) },
                    },
                ];

                for (const pr of payrollRecords) {
                    await Payroll.findOneAndUpdate(
                        { employee: emp._id, month: pr.month, year: pr.year },
                        { ...pr, employee: emp._id },
                        { upsert: true, returnDocument: 'after' }
                    );
                }
                console.log(`✅ Seeded sample payroll records for ${emp.firstName}`);
            }

            // Performance Reviews
            const performanceCount = await Performance.countDocuments({ employee: emp._id });
            if (performanceCount === 0) {
                const performanceReviews = [
                    {
                        employee: emp._id,
                        reviewerName: "David Miller (Engineering Lead)",
                        reviewCycle: "Q3",
                        year: currentYear,
                        reviewDate: new Date(`${currentYear}-09-30`),
                        status: "Acknowledged",
                        technicalSkills: 5,
                        communication: 4,
                        teamwork: 5,
                        leadership: 4,
                        punctuality: 5,
                        problemSolving: 5,
                        kpis: [
                            { title: "Sprint Delivery & Velocity", target: 100, achieved: 95, weight: 2, remarks: "Consistent sprint delivery with 95% on-time completion" },
                            { title: "Code Quality & PR Reviews", target: 100, achieved: 90, weight: 1.5, remarks: "Thorough PR reviews and minimal production bugs" },
                            { title: "System Architecture & Scalability", target: 100, achieved: 92, weight: 1.5, remarks: "Led modular architecture redesign" }
                        ],
                        overallScore: 92,
                        grade: "Excellent",
                        strengths: "Outstanding problem-solving capabilities, rapid prototyping, and high technical quality.",
                        areasOfImprovement: "Can delegate more low-priority tasks to junior developers.",
                        goals: "Mentor junior engineers and drive microservices migration next quarter.",
                        managerComments: "Continues to be a cornerstone of the team. Promoted high technical standards.",
                        employeeComments: "Thank you for the constructive feedback. Excited to take on larger responsibilities.",
                        incrementRecommended: true,
                        incrementPercent: 12,
                        promotionRecommended: true,
                    },
                    {
                        employee: emp._id,
                        reviewerName: "David Miller (Engineering Lead)",
                        reviewCycle: "Q2",
                        year: currentYear,
                        reviewDate: new Date(`${currentYear}-06-30`),
                        status: "Acknowledged",
                        technicalSkills: 4,
                        communication: 4,
                        teamwork: 4,
                        leadership: 4,
                        punctuality: 4,
                        problemSolving: 5,
                        kpis: [
                            { title: "Core Features Development", target: 100, achieved: 88, weight: 2, remarks: "Delivered attendance and leave modules on schedule" },
                            { title: "API Integration & Testing", target: 100, achieved: 85, weight: 1.5, remarks: "Coverage improved by 25%" }
                        ],
                        overallScore: 86,
                        grade: "Good",
                        strengths: "Strong technical domain knowledge, timely issue resolution, and dependable teamwork.",
                        areasOfImprovement: "Cross-functional communication with design and product teams can be more frequent.",
                        goals: "Optimize backend database queries and refine mobile API response payloads.",
                        managerComments: "Great quarter overall with significant contributions to HRMS core milestones.",
                        employeeComments: "Appreciate the feedback and will coordinate earlier with the design team.",
                        incrementRecommended: false,
                        incrementPercent: 0,
                        promotionRecommended: false,
                    }
                ];

                for (const pr of performanceReviews) {
                    await Performance.findOneAndUpdate(
                        { employee: emp._id, reviewCycle: pr.reviewCycle, year: pr.year },
                        { ...pr, employee: emp._id },
                        { upsert: true, returnDocument: 'after' }
                    );
                }
                console.log(`✅ Seeded sample performance reviews for ${emp.firstName}`);
            }
        }

        // ─── 4. Seed Company Holidays ───────────────────────────────────
        const holidayCount = await Holiday.countDocuments({});
        if (holidayCount === 0) {
            await Holiday.create([
                {
                    name: "New Year's Day",
                    description: "First day of the new year",
                    date: new Date(`${currentYear}-01-01`),
                    type: "National",
                    isApproved: true,
                    createdBy: adminUser._id,
                    color: "#4F46E5",
                },
                {
                    name: "Republic Day",
                    description: "National holiday celebrating constitution",
                    date: new Date(`${currentYear}-01-26`),
                    type: "National",
                    isApproved: true,
                    createdBy: adminUser._id,
                    color: "#16A34A",
                },
                {
                    name: "Independence Day",
                    description: "National Independence Day",
                    date: new Date(`${currentYear}-08-15`),
                    type: "National",
                    isApproved: true,
                    createdBy: adminUser._id,
                    color: "#EA580C",
                },
                {
                    name: "Diwali",
                    description: "Festival of Lights",
                    date: new Date(`${currentYear}-11-01`),
                    type: "Religious",
                    isApproved: true,
                    createdBy: adminUser._id,
                    color: "#D97706",
                },
                {
                    name: "Christmas",
                    description: "Christmas Day celebration",
                    date: new Date(`${currentYear}-12-25`),
                    type: "Religious",
                    isApproved: true,
                    createdBy: adminUser._id,
                    color: "#DC2626",
                }
            ]);
            console.log("✅ Seeded sample company holidays");
        }

        // ─── 5. Seed Announcements ──────────────────────────────────────
        const announcementCount = await Announcement.countDocuments({});
        if (announcementCount === 0) {
            await Announcement.create([
                {
                    title: "Welcome to our new HRMS Portal! 🚀",
                    content: "We are thrilled to launch the new mobile HRMS platform. You can now track attendance, apply for leaves, and view your tasks seamlessly.",
                    author: adminUser._id,
                    isPinned: true,
                },
                {
                    title: "Upcoming Townhall Meeting 🎙️",
                    content: "All hands meeting scheduled for this Friday at 4:00 PM. Please make sure to be on time.",
                    author: adminUser._id,
                    isPinned: false,
                }
            ]);
            console.log("✅ Seeded sample announcements");
        }

        console.log("\n=======================================================");
        console.log("🎉 SEED COMPLETED SUCCESSFULLY!");
        console.log("=======================================================");
        console.log("Use any of the following credentials to log in:\n");
        console.log("👤 USER CREDENTIALS (Sucheta):");
        console.log("   Email:    suchetapriyadarshini800@gmail.com");
        console.log("   Password: password123");
        console.log("   Role:     employee");
        console.log("   Name:     Sucheta Priyadarsini (Mobile App Developer)\n");
        console.log("👤 EMPLOYEE CREDENTIALS (Alex):");
        console.log("   Email:    emp@gmail.com");
        console.log("   Password: emp123");
        console.log("   Role:     employee");
        console.log("   Name:     Alex Johnson (Senior Software Engineer)\n");
        console.log("👤 SECONDARY EMPLOYEE CREDENTIALS (Sarah):");
        console.log("   Email:    employee@hr.com");
        console.log("   Password: employee123");
        console.log("   Role:     employee");
        console.log("   Name:     Sarah Miller (UI/UX Designer)\n");
        console.log("🛡️ ADMIN CREDENTIALS:");
        console.log("   Email:    admin@hr.com");
        console.log("   Password: admin123");
        console.log("   Role:     admin");
        console.log("=======================================================\n");

        process.exit(0);
    } catch (error) {
        console.error("❌ Seed failed:", error);
        process.exit(1);
    }
};

seedData();
