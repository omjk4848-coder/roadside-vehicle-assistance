require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Database = require("better-sqlite3");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "development-only-change-this-secret";
const dbFile = process.env.DATABASE_FILE || "./data/roadside.db";
fs.mkdirSync(path.dirname(path.resolve(dbFile)), { recursive: true });
const db = new Database(dbFile);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','mechanic','admin')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS mechanics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  area TEXT NOT NULL,
  phone TEXT NOT NULL,
  rating REAL NOT NULL DEFAULT 4.7,
  available INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  mechanic_id INTEGER REFERENCES mechanics(id),
  service TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  vehicle_model TEXT NOT NULL,
  location TEXT NOT NULL,
  preferred_time TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK(status IN ('Pending','Accepted','On the way','Completed','Cancelled')),
  estimated_cost INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const mechanicCount = db.prepare("SELECT COUNT(*) AS n FROM mechanics").get().n;
if (!mechanicCount) {
  const insert = db.prepare("INSERT INTO mechanics (name,specialty,area,phone,rating) VALUES (?,?,?,?,?)");
  [
    ["Amit Patil","Two-wheeler specialist","Kothrud, Pune","9000000001",4.8],
    ["Sneha Kulkarni","Car diagnostics & battery","Baner, Pune","9000000002",4.9],
    ["Rahul Shinde","Puncture & towing support","Hadapsar, Pune","9000000003",4.7],
    ["Imran Shaikh","Engine and general repair","Wakad, Pune","9000000004",4.6]
  ].forEach(m => insert.run(...m));
}

function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: "7d" });
}
function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Please log in to continue." });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}
function allowRoles(...roles) {
  return (req, res, next) => roles.includes(req.user.role)
    ? next() : res.status(403).json({ error: "You do not have permission for this action." });
}
const prices = {
  "Flat tyre / puncture": 250,
  "Battery jump-start": 350,
  "Fuel delivery": 400,
  "Towing assistance": 800,
  "Engine breakdown": 600,
  "General mechanic visit": 500
};

app.get("/api/health", (req, res) => res.json({ status: "ok", service: "Roadside Assist API" }));

app.post("/api/auth/register", async (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !phone || !password) return res.status(400).json({ error: "All fields are required." });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users(name,email,phone,password_hash) VALUES(?,?,?,?)")
      .run(name.trim(), email.toLowerCase().trim(), phone.trim(), hash);
    const user = db.prepare("SELECT id,name,email,phone,role FROM users WHERE id=?").get(result.lastInsertRowid);
    res.status(201).json({ token: createToken(user), user });
  } catch (e) {
    res.status(409).json({ error: e.code === "SQLITE_CONSTRAINT_UNIQUE" ? "An account with this email already exists." : "Could not create account." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare("SELECT * FROM users WHERE email=?").get(String(email || "").toLowerCase().trim());
  if (!user || !(await bcrypt.compare(String(password || ""), user.password_hash)))
    return res.status(401).json({ error: "Incorrect email or password." });
  const safeUser = { id:user.id, name:user.name, email:user.email, phone:user.phone, role:user.role };
  res.json({ token: createToken(safeUser), user: safeUser });
});

app.get("/api/me", auth, (req, res) => {
  const user = db.prepare("SELECT id,name,email,phone,role FROM users WHERE id=?").get(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });
  res.json({ user });
});

app.get("/api/services", (req, res) => {
  res.json(Object.entries(prices).map(([name, price]) => ({ name, estimatedCost: price })));
});

app.get("/api/mechanics", (req, res) => {
  const { area } = req.query;
  const rows = area
    ? db.prepare("SELECT * FROM mechanics WHERE available=1 AND area LIKE ? ORDER BY rating DESC").all(`%${area}%`)
    : db.prepare("SELECT * FROM mechanics WHERE available=1 ORDER BY rating DESC").all();
  res.json(rows);
});

app.post("/api/bookings", auth, allowRoles("customer","admin"), (req, res) => {
  const { service, vehicleType, vehicleModel, location, preferredTime, description, mechanicId } = req.body || {};
  if (!service || !prices[service] || !vehicleType || !vehicleModel || !location || !preferredTime)
    return res.status(400).json({ error: "Complete all required booking fields." });
  if (mechanicId && !db.prepare("SELECT id FROM mechanics WHERE id=? AND available=1").get(mechanicId))
    return res.status(400).json({ error: "Selected mechanic is not available." });
  const result = db.prepare(`INSERT INTO bookings
    (user_id,mechanic_id,service,vehicle_type,vehicle_model,location,preferred_time,description,estimated_cost)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(
      req.user.id, mechanicId || null, service, vehicleType, vehicleModel.trim(),
      location.trim(), preferredTime, (description || "").trim(), prices[service]
    );
  const booking = db.prepare(`SELECT b.*, m.name AS mechanic_name FROM bookings b
    LEFT JOIN mechanics m ON m.id=b.mechanic_id WHERE b.id=?`).get(result.lastInsertRowid);
  res.status(201).json({ message: "Your assistance request has been submitted.", booking });
});

app.get("/api/bookings", auth, (req, res) => {
  let rows;
  if (req.user.role === "admin") {
    rows = db.prepare(`SELECT b.*,u.name AS customer_name,u.phone AS customer_phone,m.name AS mechanic_name
      FROM bookings b JOIN users u ON u.id=b.user_id LEFT JOIN mechanics m ON m.id=b.mechanic_id
      ORDER BY b.created_at DESC`).all();
  } else if (req.user.role === "mechanic") {
    rows = db.prepare(`SELECT b.*,u.name AS customer_name,u.phone AS customer_phone,m.name AS mechanic_name
      FROM bookings b JOIN users u ON u.id=b.user_id LEFT JOIN mechanics m ON m.id=b.mechanic_id
      WHERE b.mechanic_id=(SELECT id FROM mechanics WHERE phone=(SELECT phone FROM users WHERE id=?))
      ORDER BY b.created_at DESC`).all(req.user.id);
  } else {
    rows = db.prepare(`SELECT b.*,m.name AS mechanic_name FROM bookings b
      LEFT JOIN mechanics m ON m.id=b.mechanic_id WHERE b.user_id=? ORDER BY b.created_at DESC`).all(req.user.id);
  }
  res.json(rows);
});

app.patch("/api/bookings/:id/status", auth, allowRoles("mechanic","admin"), (req, res) => {
  const allowed = ["Accepted","On the way","Completed","Cancelled"];
  const { status } = req.body || {};
  if (!allowed.includes(status)) return res.status(400).json({ error: "Invalid booking status." });
  const booking = db.prepare("SELECT * FROM bookings WHERE id=?").get(req.params.id);
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (req.user.role === "mechanic") {
    const mechanic = db.prepare("SELECT id FROM mechanics WHERE phone=(SELECT phone FROM users WHERE id=?)").get(req.user.id);
    if (!mechanic || booking.mechanic_id !== mechanic.id) return res.status(403).json({ error: "This booking is not assigned to you." });
  }
  db.prepare("UPDATE bookings SET status=? WHERE id=?").run(status, req.params.id);
  res.json({ message: "Booking status updated." });
});

app.patch("/api/bookings/:id/cancel", auth, (req, res) => {
  const booking = db.prepare("SELECT * FROM bookings WHERE id=? AND user_id=?").get(req.params.id, req.user.id);
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (["Completed","Cancelled"].includes(booking.status)) return res.status(400).json({ error: "This booking can no longer be cancelled." });
  db.prepare("UPDATE bookings SET status='Cancelled' WHERE id=?").run(req.params.id);
  res.json({ message: "Booking cancelled." });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Roadside Assist running at http://localhost:${PORT}`));
