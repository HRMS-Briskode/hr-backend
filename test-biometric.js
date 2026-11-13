// @ts-nocheck
/**
 * Standalone Biometric Integration Test Script
 * Run with: node test-biometric.js
 */
require("dotenv").config();
const { parseTimeStringTo12 } = require("./services/biometricService");
const { calculateHours } = require("./utils/attendanceHelpers");
const { determineAttendanceStatus, resolveCheckInStatus } = require("./utils/attendanceTime");

async function runTests() {
  console.log("==================================================");
  console.log("🧪 BIOMETRIC ATTENDANCE INTEGRATION TEST SUITE");
  console.log("==================================================\n");

  // ── TEST 1: Time Parsing & Normalization ──
  console.log("▶ TEST 1: Parsing Biometric Timestamps (ISO to 12h AM/PM)");
  const samplePunches = [
    { raw: "2023-07-01T10:00:00", expected: "10:00 AM" },
    { raw: "2023-07-01T18:35:00", expected: "6:35 PM" },
    { raw: "2023-07-01T13:00:00", expected: "1:00 PM" },
    { raw: "2023-07-01T09:15:00", expected: "9:15 AM" },
  ];

  let test1Passed = true;
  samplePunches.forEach(({ raw, expected }) => {
    const parsed = parseTimeStringTo12(raw);
    const pass = parsed === expected;
    if (!pass) test1Passed = false;
    console.log(`   ${pass ? "✅" : "❌"} ${raw}  -->  "${parsed}" (Expected: "${expected}")`);
  });

  // ── TEST 2: Status Calculation Rules (including 1-3 hr half day rule) ──
  console.log("\n▶ TEST 2: Attendance Status Logic & 1-3 Hour Half Day Rule");
  const scenarios = [
    {
      desc: "Full working day (10:00 AM to 6:35 PM)",
      checkIn: "10:00 AM",
      checkOut: "6:35 PM",
      expectedStatus: "Present",
    },
    {
      desc: "Late check-in full day (10:45 AM to 6:35 PM)",
      checkIn: "10:45 AM",
      checkOut: "6:35 PM",
      expectedStatus: "Late",
    },
    {
      desc: "Half Day: 2 hours worked (10:00 AM to 12:00 PM)",
      checkIn: "10:00 AM",
      checkOut: "12:00 PM",
      expectedStatus: "Half Day",
    },
    {
      desc: "Absent: < 1 hour worked (10:00 AM to 10:30 AM)",
      checkIn: "10:00 AM",
      checkOut: "10:30 AM",
      expectedStatus: "Absent",
    },
    {
      desc: "Afternoon check-in after 1:00 PM (1:30 PM to 5:30 PM)",
      checkIn: "1:30 PM",
      checkOut: "5:30 PM",
      expectedStatus: "Half Day",
    },
  ];

  scenarios.forEach(({ desc, checkIn, checkOut, expectedStatus }) => {
    const hours = calculateHours(checkIn, checkOut);
    const status = determineAttendanceStatus(checkIn, hours);
    const pass = status === expectedStatus;
    console.log(`   ${pass ? "✅" : "❌"} ${desc}`);
    console.log(`      Hours: ${hours} hrs | Status: "${status}" (Expected: "${expectedStatus}")`);
  });

  // ── TEST 3: Live API Endpoint Connectivity Check ──
  console.log("\n▶ TEST 3: Testing Configured Endpoint Connectivity");
  const apiUrl = process.env.BIOMETRIC_API_URL;
  const apiKey = process.env.BIOMETRIC_API_KEY;

  console.log(`   URL in .env: ${apiUrl || "(Not set)"}`);
  if (!apiUrl) {
    console.log("   ⚠️ BIOMETRIC_API_URL is not set in server/.env");
    return;
  }

  try {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const testUrl = `${apiUrl}?StartDate=${todayStr}&EndDate=${todayStr}`;
    console.log(`   Connecting to: ${testUrl} ...`);

    const headers = { Accept: "application/json" };
    if (apiKey) {
      headers["Authorization"] = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
    }

    const res = await fetch(testUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });

    console.log(`   📡 Response Status: ${res.status} ${res.statusText}`);
    const bodyText = await res.text();
    console.log(`   📦 Raw Body Preview: ${bodyText.slice(0, 300)}...`);

    try {
      const json = JSON.parse(bodyText);
      const records = json?.Data || json?.data || (Array.isArray(json) ? json : []);
      console.log(`   🎉 Successfully parsed JSON! Received ${records.length} punch records.`);
    } catch {
      console.log("   ⚠️ Response was not JSON format.");
    }
  } catch (err) {
    console.log(`   ℹ️ Endpoint connection attempt: ${err.message}`);
    console.log("   (Note: If the vendor machine / static IP is not live yet, this is expected until vendor activation).");
  }

  // ── TEST 4: Real Machine Punches Simulation (from your Secureye screen) ──
  console.log("\n▶ TEST 4: Processing Real Machine Punches from Device (Secureye S-B8CB)");
  const realPunches = [
    { EnrollNo: "4", DateTime: "2026/11/12 12:05:00" },
    { EnrollNo: "16", DateTime: "2026/11/12 12:06:00" },
    { EnrollNo: "4", DateTime: "2026/11/12 12:47:00" },
  ];

  console.log("   Received 3 real punch logs from machine:");
  console.log("   - EnrollNo 4  @ 12:05:00 (First Punch / Check-In)");
  console.log("   - EnrollNo 16 @ 12:06:00 (First Punch / Check-In)");
  console.log("   - EnrollNo 4  @ 12:47:00 (Second Punch / Check-Out)");

  // Group by employee
  const punchEmp4In = parseTimeStringTo12("2026-11-12T12:05:00");
  const punchEmp4Out = parseTimeStringTo12("2026-11-12T12:47:00");
  const hoursEmp4 = calculateHours(punchEmp4In, punchEmp4Out);
  const statusEmp4 = determineAttendanceStatus(punchEmp4In, hoursEmp4);

  console.log(`   👉 Employee [Biometric ID 4]: In = ${punchEmp4In}, Out = ${punchEmp4Out}`);
  console.log(`      Total Hours: ${hoursEmp4} hrs -> Status: "${statusEmp4}" (< 1h = Absent)`);

  const punchEmp16In = parseTimeStringTo12("2026-11-12T12:06:00");
  const statusEmp16 = resolveCheckInStatus(punchEmp16In);
  console.log(`   👉 Employee [Biometric ID 16]: In = ${punchEmp16In}, Out = (In Progress)`);
  console.log(`      Status: "${statusEmp16}" (Checked in on duty)`);

  console.log("\n==================================================");
  console.log("✨ Test suite finished.");
  console.log("==================================================");
}

runTests();

