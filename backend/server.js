const express = require("express");
const cors = require("cors");
const multer = require("multer");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const fs = require("fs");

const app = express();

// Enable CORS so frontend can talk to backend
app.use(cors());

// Ensure uploads folder exists
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

// Multer storage config
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadDir),
  filename: (_, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, Date.now() + "-" + safeName);
  },
});
const upload = multer({ storage });

// SQLite DB setup
const db = new sqlite3.Database(path.join(__dirname, "recordings.db"));
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS recordings(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT,
    size INTEGER,
    createdAt TEXT
  )`);
});

// Serve uploaded files
app.use("/uploads", express.static(uploadDir));

/**
 * POST /api/recordings
 * Upload a recording + metadata
 */
app.post("/api/recordings", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const size = req.file.size;
  const createdAt = new Date().toISOString();

  db.run(
    "INSERT INTO recordings(filename, size, createdAt) VALUES (?, ?, ?)",
    [req.file.filename, size, createdAt],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({
        id: this.lastID,
        filename: req.file.filename,
        url: "/uploads/" + req.file.filename,
      });
    }
  );
});

/**
 * GET /api/recordings
 * List all recordings
 */
app.get("/api/recordings", (req, res) => {
  db.all("SELECT * FROM recordings ORDER BY id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows.map((r) => ({ ...r, url: "/uploads/" + r.filename })));
  });
});

/**
 * GET /api/recordings/:id
 * Fetch/play a specific recording
 */
app.get("/api/recordings/:id", (req, res) => {
  db.get("SELECT * FROM recordings WHERE id=?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: "Not found" });

    const filePath = path.join(uploadDir, row.filename);
    res.sendFile(filePath);
  });
});

// Root check
app.get("/", (req, res) => res.send("🎥 Screen Recorder API running"));

// 🚀 Start server on port 5000
const PORT = 5000;
app.listen(PORT, () => console.log("✅ API running on :" + PORT));
