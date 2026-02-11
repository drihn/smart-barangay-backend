// C:\Thesis\smart_barangay\smart_barangay_app\backend\index.js
console.log("🔥 RUNNING CORRECT BACKEND FILE: smart_barangay_app/backend/index.js");

const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const app = express();

app.use(cors());
app.use(express.json());

// log every request
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "Barangay123!",
  database: "smart_barangay",
});

db.connect((err) => {
  if (err) {
    console.error("❌ Database connection error:", err.message);
    process.exit(1);
  }
  console.log("✅ Connected to MySQL database!");
});

// Root route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "✅ BACKEND SERVER IS RUNNING!",
    port: 5000,
    time: new Date().toLocaleString(),
  });
});

/* ===============================
   QUICK: list routes (debug)
================================ */
app.get("/api/routes", (req, res) => {
  const routes = [];
  app._router.stack.forEach((m) => {
    if (m.route && m.route.path) {
      const methods = Object.keys(m.route.methods)
        .map((x) => x.toUpperCase())
        .join(", ");
      routes.push({ path: m.route.path, methods });
    }
  });
  res.json(routes);
});

/* ===============================
   USERS
================================ */
app.post("/signup", (req, res) => {
  const { first_name, email, password } = req.body;

  const sql = `INSERT INTO users (first_name, email, password) VALUES (?, ?, ?)`;
  db.query(sql, [first_name, email, password], (err, result) => {
    if (err) {
      if (err.code === "ER_DUP_ENTRY") {
        return res.status(400).json({ error: "Email already exists" });
      }
      console.error("Signup error:", err);
      return res.status(500).json({ error: "Registration failed" });
    }
    res.json({ message: "Registration successful - pending approval", userId: result.insertId });
  });
});

/* ===============================
   REPORTS (Citizen submit + privacy)
================================ */

// ✅ TEST route
app.get("/api/reports/test", (req, res) => {
  res.json({ ok: true, message: "Reports API is working ✅" });
});

// ✅ Citizen submits a report
app.post("/api/reports", (req, res) => {
  const { user_id, incident_type, description, location } = req.body;

  if (!user_id || !incident_type || !description) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const sql = `
    INSERT INTO reports (user_id, incident_type, description, location)
    VALUES (?, ?, ?, ?)
  `;

  db.query(sql, [user_id, incident_type, description, location || null], (err, result) => {
    if (err) {
      console.error("Create report error:", err);
      return res.status(500).json({ error: "Failed to submit report" });
    }
    res.json({ message: "Report submitted", reportId: result.insertId });
  });
});

// ✅ Citizen views ONLY their own reports
app.get("/api/reports/my/:userId", (req, res) => {
  const userId = Number(req.params.userId);

  const sql = `
    SELECT id, incident_type, description, location,
           response_status, admin_notes, responded_at,
           created_at, updated_at
    FROM reports
    WHERE user_id = ?
    ORDER BY created_at DESC
  `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error("Fetch my reports error:", err);
      return res.status(500).json({ error: "Failed to fetch reports" });
    }
    res.json(results);
  });
});

/* ===============================
   ADMIN REPORTS
================================ */
app.get("/api/admin/reports", (req, res) => {
  const adminId = Number(req.query.admin_id);

  const checkAdminSql = `
    SELECT id FROM users
    WHERE id = ? AND role = 'admin' AND status = 'approve'
    LIMIT 1
  `;

  db.query(checkAdminSql, [adminId], (err, adminRows) => {
    if (err) return res.status(500).json({ error: "Server error" });
    if (!adminRows || adminRows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: Admin only" });
    }

    const sql = `
      SELECT r.*,
             u.first_name AS citizen_name,
             u.email AS citizen_email
      FROM reports r
      JOIN users u ON u.id = r.user_id
      ORDER BY r.created_at DESC
    `;

    db.query(sql, (err2, results) => {
      if (err2) {
        console.error("Fetch admin reports error:", err2);
        return res.status(500).json({ error: "Failed to fetch admin reports" });
      }
      res.json(results);
    });
  });
});

app.put("/api/admin/reports/:reportId/status", (req, res) => {
  const reportId = Number(req.params.reportId);
  const { admin_id, response_status, admin_notes } = req.body;

  const allowed = ["pending", "in_progress", "responded", "resolved", "rejected"];
  if (!allowed.includes(response_status)) {
    return res.status(400).json({ error: "Invalid response status" });
  }

  const checkAdminSql = `
    SELECT id FROM users
    WHERE id = ? AND role = 'admin' AND status = 'approve'
    LIMIT 1
  `;

  db.query(checkAdminSql, [admin_id], (err, adminRows) => {
    if (err) return res.status(500).json({ error: "Server error" });
    if (!adminRows || adminRows.length === 0) {
      return res.status(403).json({ error: "Unauthorized: Admin only" });
    }

    const updateSql = `
      UPDATE reports
      SET response_status = ?, admin_notes = ?, responded_at = NOW()
      WHERE id = ?
    `;

    db.query(updateSql, [response_status, admin_notes || null, reportId], (err2, result) => {
      if (err2) {
        console.error("Update response status error:", err2);
        return res.status(500).json({ error: "Failed to update response status" });
      }
      if (result.affectedRows === 0) return res.status(404).json({ error: "Report not found in database" });
      res.json({ message: "Response status updated" });
    });
  });
});

/* ===============================
   FINAL: catch-all 404 (IMPORTANT)
================================ */
app.use((req, res) => {
  res.status(404).json({
    error: "Route not found",
    method: req.method,
    path: req.originalUrl,
  });
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`✅ Backend server running on http://localhost:${PORT}`);
});
