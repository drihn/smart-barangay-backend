const express = require("express");
const router = express.Router();
const db = require("../db"); // or ../config/db depending on your setup

// GET posts with display limit
router.get("/", async (req, res) => {
  const limit = Number(req.query.limit) || 50;

  try {
    const [rows] = await db.query(
      "SELECT * FROM posts ORDER BY created_at DESC LIMIT ?",
      [limit]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch posts" });
  }
});

module.exports = router;
