// C:\Users\kalli\smart_barangay\smart_barangay\smart_barangay_app\backend\server.js

require('dotenv').config(); // ADD THIS LINE
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
console.log('🔧 Environment:', process.env.NODE_ENV || 'development');


const app = express();
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true
}));

app.use(express.json());

/* ================== MYSQL CONNECTION (POOL) ================== */
/* ================== MYSQL CONNECTION (POOL) ================== */
const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "Barangay123!",
  database: process.env.DB_NAME || "smart_barangay",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

db.getConnection((err, conn) => {
  if (err) {
    console.log("❌ MySQL Connection Failed:", err.message);
  } else {
    console.log("✅ Connected to MySQL database");
    conn.release();
  }
});

/* ================== ROUTES ================== */

// Root route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "✅ BACKEND SERVER IS RUNNING!",
    port: 5000,
    time: new Date().toLocaleString(),
  });
});

/* ✅ REPORTS TEST ROUTE (IMPORTANT) */
app.get("/api/reports/test", (req, res) => {
  res.json({ ok: true, message: "Reports API is working ✅" });
});

/* ================== DEBUG DATABASE ================== */
app.get("/api/debug-db", async (req, res) => {
  try {
    const [test] = await db.promise().query("SELECT 1 as test");
    const [users] = await db
      .promise()
      .query("SELECT id, first_name, email, status FROM users ORDER BY id DESC");

    res.json({
      success: true,
      dbConnected: true,
      testResult: test[0].test,
      totalUsers: users.length,
      users: users,
      message: "Database connection successful",
    });
  } catch (err) {
    console.error("❌ Database debug error:", err);
    res.status(500).json({
      success: false,
      dbConnected: false,
      error: err.message,
    });
  }
});

/* ================== CHECK TABLE STRUCTURE ================== */
app.get("/api/check-table", async (req, res) => {
  try {
    const [structure] = await db.promise().query("DESCRIBE users");
    const [statusValues] = await db
      .promise()
      .query("SELECT DISTINCT status, COUNT(*) as count FROM users GROUP BY status");

    res.json({
      success: true,
      tableStructure: structure,
      statusValues: statusValues,
      message: "Table check successful",
    });
  } catch (err) {
    console.error("❌ Table check error:", err);
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

/* ================== CITIZEN LOGIN ================== */
app.post("/citizen-login", async (req, res) => {
  const { email, password } = req.body;
  console.log("🔐 Login attempt:", email);

  try {
    const [users] = await db.promise().query("SELECT * FROM users WHERE email = ?", [email]);

    if (users.length === 0)
      return res.status(401).json({ success: false, error: "Email not found" });

    const user = users[0];

    if (user.password !== password)
      return res.status(401).json({ success: false, error: "Incorrect password" });

    if (user.status !== "approve")
      return res.status(401).json({
        success: false,
        error: `Account not approved. Status: ${user.status}`,
      });

    res.json({
      success: true,
      message: "Login successful",
      citizen: {
        id: user.id,
        first_name: user.first_name,
        email: user.email,
        role: user.role || "citizen",
      },
    });
  } catch (err) {
    console.error("❌ Login error:", err);
    res.status(500).json({ success: false, error: "Server error" });
  }
});

/* ================== SIGNUP ================== */
app.post("/signup", async (req, res) => {
  const { full_name, email, password } = req.body;

  try {
    const sql = `INSERT INTO users (first_name, email, password, status, role)
                 VALUES (?, ?, ?, 'pending', 'citizen')`;

    const [result] = await db.promise().query(sql, [full_name, email, password]);

    res.json({
      success: true,
      message: "Registration successful - pending approval",
      userId: result.insertId,
    });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY")
      return res.status(400).json({ success: false, error: "Email already exists" });

    console.error("❌ Registration error:", err);
    res.status(500).json({ success: false, error: "Registration failed" });
  }
});

/* ================== ADMIN LOGIN ================== */
app.post("/admin-login", async (req, res) => {
  const { email, password } = req.body;

  try {
    const [users] = await db
      .promise()
      .query("SELECT * FROM users WHERE email = ? AND role = 'admin'", [email]);

    if (users.length === 0)
      return res.status(401).json({ success: false, error: "Admin not found" });

    const user = users[0];

    if (user.password !== password)
      return res.status(401).json({ success: false, error: "Incorrect password" });

    res.json({
      success: true,
      message: "Admin login successful",
      admin: {
        id: user.id,
        first_name: user.first_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("❌ Admin login error:", err);
    res.status(500).json({ success: false, error: "Server error" });
  }
});

/* ================== DEBUG USERS ================== */
app.get("/debug-users", async (req, res) => {
  try {
    const [users] = await db
      .promise()
      .query("SELECT id, first_name, email, role, status FROM users ORDER BY id DESC");

    res.json({ success: true, count: users.length, users });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* ================== GET PENDING USERS ================== */
app.get("/api/pending-users", async (req, res) => {
  console.log("📥 Fetching pending users from database...");

  try {
    const [rows] = await db.promise().query(
      `SELECT id, first_name, email, status, created_at
       FROM users
       WHERE status = 'pending'
       ORDER BY id DESC`
    );

    console.log(`✅ Found ${rows.length} pending users`);
    res.json({ success: true, users: rows, count: rows.length });
  } catch (error) {
    console.error("❌ Error fetching pending users:", error);
    res.status(500).json({ success: false, error: "Failed to fetch pending users" });
  }
});

/* ================== APPROVE USER - ENHANCED ================== */
app.post("/api/approve-user", async (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ success: false, error: "User ID is required" });
  }

  try {
    const [check] = await db
      .promise()
      .query("SELECT id, first_name, email, status FROM users WHERE id = ?", [userId]);

    if (check.length === 0) {
      return res.status(404).json({ success: false, error: `User ID ${userId} not found` });
    }

    const [result] = await db.promise().query('UPDATE users SET status = "approve" WHERE id = ?', [
      userId,
    ]);

    const [updated] = await db
      .promise()
      .query("SELECT id, first_name, email, status FROM users WHERE id = ?", [userId]);

    res.json({
      success: true,
      message: "User approved successfully",
      affectedRows: result.affectedRows,
      changedRows: result.changedRows,
      user: updated[0],
    });
  } catch (error) {
    console.error("🔥 ERROR APPROVING USER:", error);
    res.status(500).json({ success: false, error: "Failed to approve user", details: error.message });
  }
});

/* ================== REJECT USER - ENHANCED ================== */
app.post("/api/reject-user", async (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ success: false, error: "User ID is required" });
  }

  try {
    const [check] = await db
      .promise()
      .query("SELECT id, first_name, email, status FROM users WHERE id = ?", [userId]);

    if (check.length === 0) {
      return res.status(404).json({ success: false, error: `User ID ${userId} not found` });
    }

    // your enum is 'reject' (not 'rejected')
    const statusUsed = "reject";

    const [result] = await db
      .promise()
      .query("UPDATE users SET status = ? WHERE id = ?", [statusUsed, userId]);

    const [updated] = await db
      .promise()
      .query("SELECT id, first_name, email, status FROM users WHERE id = ?", [userId]);

    res.json({
      success: true,
      message: `User rejected successfully (status set to: ${statusUsed})`,
      affectedRows: result.affectedRows,
      changedRows: result.changedRows,
      statusUsed: statusUsed,
      user: updated[0],
    });
  } catch (error) {
    console.error("🔥 ERROR REJECTING USER:", error);
    res.status(500).json({ success: false, error: "Failed to reject user", details: error.message });
  }
});

/* ===============================
   REPORTS (Citizen submit + Privacy)
================================ */

// ✅ Citizen submits a report (DB)
app.post("/api/reports", async (req, res) => {
  const { user_id, incident_type, description, location } = req.body;

  if (!user_id || !incident_type || !description) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const sql = `
      INSERT INTO reports (user_id, incident_type, description, location)
      VALUES (?, ?, ?, ?)
    `;

    const [result] = await db
      .promise()
      .query(sql, [user_id, incident_type, description, location || null]);

    res.json({ message: "Report submitted", reportId: result.insertId });
  } catch (err) {
    console.error("Create report error:", err);
    res.status(500).json({ error: "Failed to submit report" });
  }
});
/* ===============================
   REPORTS (Citizen Edit/Delete - Owner Only)
================================ */

// ✅ Citizen updates (edit) OWN report
app.put("/api/reports/:reportId", async (req, res) => {
  const reportId = Number(req.params.reportId);
  const { user_id, incident_type, description, location } = req.body;

  if (!reportId) return res.status(400).json({ error: "Invalid reportId" });
  if (!user_id) return res.status(400).json({ error: "Missing user_id" });
  if (!incident_type || !description) {
    return res.status(400).json({ error: "incident_type and description are required" });
  }

  try {
    // 🔒 Owner check: citizen can only edit their own report
    const [rows] = await db.promise().query(
      "SELECT id FROM reports WHERE id = ? AND user_id = ? LIMIT 1",
      [reportId, user_id]
    );

    if (rows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: not your report" });
    }

    const [result] = await db.promise().query(
      `
        UPDATE reports
        SET incident_type = ?, description = ?, location = ?, updated_at = NOW()
        WHERE id = ?
      `,
      [incident_type, description, location || null, reportId]
    );

    res.json({ message: "Report updated", affectedRows: result.affectedRows });
  } catch (err) {
    console.error("Edit report error:", err);
    res.status(500).json({ error: "Failed to update report" });
  }
});

// ✅ Citizen deletes OWN report
app.delete("/api/reports/:reportId", async (req, res) => {
  const reportId = Number(req.params.reportId);
  const { user_id } = req.body; // send user_id in body for ownership check

  if (!reportId) return res.status(400).json({ error: "Invalid reportId" });
  if (!user_id) return res.status(400).json({ error: "Missing user_id" });

  try {
    // 🔒 Owner check
    const [rows] = await db.promise().query(
      "SELECT id FROM reports WHERE id = ? AND user_id = ? LIMIT 1",
      [reportId, user_id]
    );

    if (rows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: not your report" });
    }

    const [result] = await db.promise().query("DELETE FROM reports WHERE id = ?", [reportId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Report not found" });
    }

    res.json({ message: "Report deleted" });
  } catch (err) {
    console.error("Delete report error:", err);
    res.status(500).json({ error: "Failed to delete report" });
  }
});


// ✅ Citizen views ONLY their own reports (privacy)
app.get("/api/reports/my/:userId", async (req, res) => {
  const userId = Number(req.params.userId);

  try {
    const sql = `
      SELECT id, user_id, incident_type, description, location,
             response_status, admin_notes, responded_at,
             created_at, updated_at
      FROM reports
      WHERE user_id = ?
      ORDER BY created_at DESC
    `;

    const [rows] = await db.promise().query(sql, [userId]);
    res.json(rows);
  } catch (err) {
    console.error("Fetch my reports error:", err);
    res.status(500).json({ error: "Failed to fetch reports" });
  }
});

/* ===============================
   ADMIN REPORTS (Emergency Response)
================================ */

// ✅ Admin views ALL reports
app.get("/api/admin/reports", async (req, res) => {
  const adminId = Number(req.query.admin_id);

  try {
    // check admin
    const [adminRows] = await db
      .promise()
      .query(
        `SELECT id FROM users WHERE id = ? AND role = 'admin' AND status = 'approve' LIMIT 1`,
        [adminId]
      );

    if (!adminRows || adminRows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: Admin only" });
    }

    const [rows] = await db.promise().query(`
      SELECT r.*,
             u.first_name AS citizen_name,
             u.email AS citizen_email
      FROM reports r
      JOIN users u ON u.id = r.user_id
      ORDER BY r.created_at DESC
    `);

    res.json(rows);
  } catch (err) {
    console.error("Fetch admin reports error:", err);
    res.status(500).json({ error: "Failed to fetch admin reports" });
  }
});

// ✅ Admin updates response status
app.put("/api/admin/reports/:reportId/status", async (req, res) => {
  const reportId = Number(req.params.reportId);
  const { admin_id, response_status, admin_notes } = req.body;

  const allowed = ["pending", "in_progress", "responded", "resolved", "rejected"];
  if (!allowed.includes(response_status)) {
    return res.status(400).json({ error: "Invalid response status" });
  }

  try {
    // check admin
    const [adminRows] = await db
      .promise()
      .query(
        `SELECT id FROM users WHERE id = ? AND role = 'admin' AND status = 'approve' LIMIT 1`,
        [admin_id]
      );

    if (!adminRows || adminRows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: Admin only" });
    }

    const [result] = await db.promise().query(
      `
        UPDATE reports
        SET response_status = ?, admin_notes = ?, responded_at = NOW()
        WHERE id = ?
      `,
      [response_status, admin_notes || null, reportId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Report not found in database" });
    }

    res.json({ message: "Response status updated" });
  } catch (err) {
    console.error("Update response status error:", err);
    res.status(500).json({ error: "Failed to update response status" });
  }
});

/* ================== FALLBACK 404 (IMPORTANT) ================== */
app.use((req, res) => {
  res.status(404).json({ error: "Route not found", method: req.method, path: req.originalUrl });
});

/* ================== START SERVER ================== */
const PORT = process.env.PORT || 5000; // CHANGE THIS LINE
app.listen(PORT, () => {
  console.log("\n" + "=".repeat(60));
  console.log("🚀 BACKEND SERVER STARTED SUCCESSFULLY!");
  console.log("📍 LOCAL:  http://localhost:" + PORT);
  console.log("📡 Frontend should run on http://localhost:3000");
  console.log("=".repeat(60));
  console.log("\n📋 AVAILABLE ENDPOINTS:");
  console.log("1. GET  http://localhost:" + PORT + "/");
  console.log("2. GET  http://localhost:" + PORT + "/debug-users");
  console.log("3. GET  http://localhost:" + PORT + "/api/debug-db");
  console.log("4. GET  http://localhost:" + PORT + "/api/check-table");
  console.log("5. GET  http://localhost:" + PORT + "/api/pending-users");
  console.log("6. POST http://localhost:" + PORT + "/api/approve-user");
  console.log("7. POST http://localhost:" + PORT + "/api/reject-user");
  console.log("8. POST http://localhost:" + PORT + "/api/reports");
  console.log("9. GET  http://localhost:" + PORT + "/api/reports/my/:userId");
  console.log("10.GET  http://localhost:" + PORT + "/api/admin/reports?admin_id=1");
  console.log("11.PUT  http://localhost:" + PORT + "/api/admin/reports/:reportId/status");
  console.log("12.GET  http://localhost:" + PORT + "/api/reports/test");
  console.log("=".repeat(60));
});
