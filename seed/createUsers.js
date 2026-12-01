// @ts-nocheck
// server/seed/createUsers.js
// ─────────────────────────────────────────────────────────────
// Run this to create demo users in your database.
//
// Usage:
//   cd hr-backend
//   node seed/createUsers.js
// ─────────────────────────────────────────────────────────────

const mongoose = require("mongoose");
const path = require("path");
const dotenv = require("dotenv");
const User = require("../models/User");
const Employee = require("../models/Employee");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const DEMO_USERS = [
    {
        name: "Super Admin",
        email: "admin@hr.com",
        password: "admin123",
        role: "admin",
    },
    {
        name: "Alex Johnson",
        email: "emp@gmail.com",
        password: "emp123",
        role: "employee",
    },
    {
        name: "Sarah Miller",
        email: "employee@hr.com",
        password: "employee123",
        role: "employee",
    },
    {
        name: "Sucheta Priyadarsini",
        email: "suchetapriyadarshini800@gmail.com",
        password: "password123",
        role: "employee",
    }
];

const seed = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/hrms");
        console.log("✅ Connected to MongoDB");

        for (const userData of DEMO_USERS) {
            let user = await User.findOne({ email: userData.email });
            if (!user) {
                // If it is an employee, ensure employee profile exists
                let employeeRef = null;
                if (userData.role === "employee") {
                    let employee = await Employee.findOne({ email: userData.email });
                    if (!employee) {
                        const nameParts = userData.name.split(" ");
                        employee = await Employee.create({
                            firstName: nameParts[0],
                            lastName: nameParts.slice(1).join(" ") || "Employee",
                            email: userData.email,
                            phone: "+91 9876543210",
                            department: "Engineering",
                            designation: "Software Engineer",
                            salary: 60000,
                        });
                        console.log(`✅ Created Employee record: ${employee.firstName} (${employee.employeeId})`);
                    }
                    employeeRef = employee._id;
                }

                user = await User.create({
                    ...userData,
                    employee: employeeRef,
                });
                console.log(`✅ Created: ${user.name} (${user.role}) — ${user.email}`);
            } else {
                console.log(`ℹ️ Already exists: ${user.name} (${user.role}) — ${user.email}`);
            }
        }

        console.log("\n🎉 Seed complete! Use these credentials to log in:");
        console.log("─────────────────────────────────────────────");
        DEMO_USERS.forEach((u) => {
            console.log(`${u.role.toUpperCase().padEnd(8)} → ${u.email} / ${u.password}`);
        });
        console.log("─────────────────────────────────────────────");

        process.exit(0);
    } catch (error) {
        console.error("❌ Seed failed:", error.message);
        process.exit(1);
    }
};

seed();
