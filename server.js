// server.js — Updated for PKG(mm), Vf, Err (Qg removed)
// NOTE: All app structure preserved exactly as your original system.

const express = require('express');
const mysql = require('mysql2/promise');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const XLSX = require('xlsx');
const bcrypt = require('bcrypt');
const session = require('express-session');
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

const app = express();
const port = 3000;

// ---------------- middleware ----------------
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use(express.static(__dirname));

app.use(session({
  secret: "mysecret123",
  resave: false,
  saveUninitialized: false
}));

app.use(passport.initialize());
app.use(passport.session());

// ---------------- DB pools ----------------
const poolLogin = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "adi 1102",
  database: "login_system",
  waitForConnections: true,
  connectionLimit: 10
});

const poolData = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "adi 1102",
  database: "semicompare",
  waitForConnections: true,
  connectionLimit: 10
});

const pool = poolData;

// ---------------- Google Login ----------------
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const conn = await poolLogin.getConnection();
    const [rows] = await conn.query("SELECT * FROM users WHERE id=?", [id]);
    conn.release();
    done(null, rows[0] || null);
  } catch (err) {
    done(err, null);
  }
});

// SAME AS YOUR ORIGINAL
passport.use(new GoogleStrategy(
  {
    clientID: "YOUR_GOOGLE_CLIENT_ID",
    clientSecret: "YOUR_GOOGLE_CLIENT_SECRET",
    callbackURL: "/auth/google/callback"
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const email = profile.emails[0].value;
      const conn = await poolLogin.getConnection();
      const [rows] = await conn.query("SELECT * FROM users WHERE email=?", [email]);

      let user;
      if (rows.length) user = rows[0];
      else {
        const [result] = await conn.query(
          "INSERT INTO users (email, google_id) VALUES (?, ?)",
          [email, profile.id]
        );
        user = { id: result.insertId, email };
      }

      conn.release();
      return done(null, user);

    } catch (err) {
      return done(err, null);
    }
  }
));

app.get("/auth/google",
  passport.authenticate("google", { scope: ["email", "profile"] })
);

app.get("/auth/google/callback",
  passport.authenticate("google", { failureRedirect: "/login.html" }),
  (req, res) => {
    req.session.userId = req.user.id;
    req.session.email = req.user.email;
    res.redirect("/index.html");
  }
);

// ---------------- Signup / Login (UNCHANGED) ----------------
app.post("/api/signup-full", async (req, res) => {
  const { name, email, region, phone, company, password } = req.body;
  if (!name || !email || !region || !phone || !password) {
    return res.json({ success: false, error: "All required fields must be provided" });
  }

  try {
    const conn = await poolLogin.getConnection();
    const [exists] = await conn.query("SELECT * FROM users WHERE email=?", [email]);
    if (exists.length) {
      conn.release();
      return res.json({ success: false, error: "Email already exists" });
    }

    const hash = await bcrypt.hash(password, 10);

    await conn.query(
      "INSERT INTO users (name, email, region, phone, company, password) VALUES (?, ?, ?, ?, ?, ?)",
      [name, email, region, phone, company || "", hash]
    );

    conn.release();
    res.json({ success: true });
  } catch (err) {
    console.error("Signup error:", err);
    res.json({ success: false, error: "Server error" });
  }
});

app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    const conn = await poolLogin.getConnection();
    const [rows] = await conn.query("SELECT * FROM users WHERE email=?", [email]);
    conn.release();

    if (!rows.length) return res.json({ success: false, error: 'User not found' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password);

    if (!valid) return res.json({ success: false, error: 'Invalid Login' });

    req.session.userId = user.id;
    req.session.email = user.email;

    res.json({ success: true });

  } catch (err) {
    console.error("Login error:", err);
    res.json({ success: false, error: "Server error" });
  }
});

// ---------------- Upload setup ----------------
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) =>
    cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_'))
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PDF or Excel allowed'));
  },
  limits: { fileSize: 50 * 1024 * 1024 }
});

// ---------------- PDF parsing helper ----------------
const extractValue = (text, patterns) => {
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const val = parseFloat(m[1].replace(",", "."));
      if (!isNaN(val)) return val;
    }
  }
  return 0;
};

//
// =========================================================
// ⭐⭐⭐  FIXED readExcel() — supports d_rth_jc_kw + t_rth_jc_kw ⭐⭐⭐
// =========================================================
//

async function readExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  const normalize = s =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const headerMap = {};
  Object.keys(rows[0] || {}).forEach(h => {
    headerMap[normalize(h)] = h;
  });

  // UPDATED COLUMN MAP
  const colMap = {
    product_code: ['pn', 'part'],
    product_name: ['product_name'],
    manufacturer: ['manufacturer'],

    vces_v: ['vces_v'],
    ic_dc_a: ['icdc', 'ic_dc(a)'],
    icrm_a: ['icrm'],

    pkg_mm: ['pkg(mm)'],
    vcesat_typ_v: ['vcesat_typ_v'],

    vf_v: ['vf(v)'],
    err_mj: ['err(mj)'],

    d_rth_jc_kw: ['rth(k/w)d'],
    t_rth_jc_kw: ['rth(k/w)t'],

    eon_mj: ['eon(mj)'],
    eoff_mj: ['eoff(mj)'],
    weight_g: ['weight']
  };

  const getColumn = (patterns) => {
    const normPatterns = patterns.map(p => normalize(p));
    for (let h in headerMap) {
      if (normPatterns.includes(h)) return headerMap[h];
      if (normPatterns.some(np => h.includes(np))) return headerMap[h];
    }
    return null;
  };

  const mapped = {};
  for (let key in colMap) mapped[key] = getColumn(colMap[key]);

  const parseNum = val => {
    if (!val) return 0;
    const m = String(val).match(/[\d.]+/);
    return m ? parseFloat(m[0]) : 0;
  };

  return rows.map((row, i) => ({
    product_code: row[mapped.product_code] || `Unknown_${i}`,
    product_name: row[mapped.product_name] || '',
    manufacturer: row[mapped.manufacturer] || '',

    vces_v: parseNum(row[mapped.vces_v]),
    ic_dc_a: parseNum(row[mapped.ic_dc_a]),
    icrm_a: parseNum(row[mapped.icrm_a]),

    pkg_mm: parseNum(row[mapped.pkg_mm]),
    vcesat_typ_v: parseNum(row[mapped.vcesat_typ_v]),

    vf_v: parseNum(row[mapped.vf_v]),
    err_mj: parseNum(row[mapped.err_mj]),

    d_rth_jc_kw: parseNum(row[mapped.d_rth_jc_kw]),
    t_rth_jc_kw: parseNum(row[mapped.t_rth_jc_kw]),

    eon_mj: parseNum(row[mapped.eon_mj]),
    eoff_mj: parseNum(row[mapped.eoff_mj]),
    weight_g: parseNum(row[mapped.weight_g]),

    notes: "Imported from Excel"
  }));
}

//
// =========================================================
// ⭐⭐⭐ FIXED saveProductsToDB — CORRECT VALUES ORDER ⭐⭐⭐
// =========================================================
//

async function saveProductsToDB(products, table) {
  const conn = await pool.getConnection();
  try {
    const sql = `
      INSERT INTO ${table} (
        product_code, product_name, manufacturer,
        vces_v, ic_dc_a, icrm_a, pkg_mm,
        vcesat_typ_v, vf_v, err_mj,
        d_rth_jc_kw, t_rth_jc_kw,
        eon_mj, eoff_mj,
        weight_g, notes
      ) VALUES ?
    `;

    const values = products.map(p => [
      p.product_code,
      p.product_name,
      p.manufacturer,
      p.vces_v,
      p.ic_dc_a,
      p.icrm_a,
      p.pkg_mm,
      p.vcesat_typ_v,
      p.vf_v,
      p.err_mj,
      p.d_rth_jc_kw,
      p.t_rth_jc_kw,
      p.eon_mj,
      p.eoff_mj,
      p.weight_g,
      p.notes
    ]);

    await conn.query(sql, [values]);

  } finally {
    conn.release();
  }
}

// ---------------- Upload Route (unchanged)
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    const voltage = req.query.voltage || '1200';
    const persist = req.query.persist === 'true';

    let table = "igbt_1200";
    if (voltage === "650") table = "igbt_650";
    if (voltage === "1700") table = "igbt_1700";

    if (!req.file) return res.json({ success: false, error: "No file uploaded" });

    const fp = path.join(uploadDir, req.file.filename);
    const ext = path.extname(fp).toLowerCase();

    let data = [];
    if (ext === ".pdf") {
      data = [await readPDF(fp)];
    } else {
      data = await readExcel(fp);
    }

    if (persist) {
      await saveProductsToDB(data, table);
    }

    res.json({
      success: true,
      added: data.length,
      preview: data.slice(0, 10)
    });

  } catch (err) {
    console.error("Upload error:", err);
    res.json({ success: false, error: err.message });
  }
});

// ---------------- Products Fetch (unchanged)
app.get('/api/products', async (req, res) => {
  try {
    const voltage = req.query.voltage || '1200';

    let table = 'igbt_1200';
    if (voltage === "650") table = "igbt_650";
    if (voltage === "1700") table = "igbt_1700";

    const [rows] = await pool.query(`SELECT * FROM ${table}`);
    res.json(rows);

  } catch (err) {
    console.error("Products error:", err);
    res.json({ success: false, error: err.message });
  }
});

// ---------------- Compare Route (unchanged)
app.get('/api/compare', async (req, res) => {
  try {
    const ids = req.query.ids ? req.query.ids.split(',') : [];
    const voltage = req.query.voltage || '1200';

    if (!ids.length) return res.json([]);

    let table = 'igbt_1200';
    if (voltage === "650") table = "igbt_650";
    if (voltage === "1700") table = "igbt_1700";

    const sql = `SELECT * FROM ${table} WHERE id IN (${ids.map(() => '?').join(',')})`;
    const [rows] = await pool.query(sql, ids);

    res.json(rows);
  } catch (err) {
    console.error("Compare error:", err);
    res.json({ success: false, error: err.message });
  }
});

// ---------------- Start ----------------
app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
