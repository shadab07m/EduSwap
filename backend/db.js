const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { Pool } = require("pg");

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);
let pgPool = null;
let sqliteDb = null;

function createPgPool() {
  const url = process.env.DATABASE_URL;
  let useSsl = false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname || "";
    const isLocal = host === "localhost" || host === "127.0.0.1";
    const isRailwayInternal = host.endsWith(".railway.internal");
    useSsl = !isLocal && !isRailwayInternal;
  } catch {
    useSsl = process.env.NODE_ENV === "production";
  }

  return new Pool({
    connectionString: url,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });
}

function getSqliteDb() {
  if (sqliteDb) return sqliteDb;
  const { DatabaseSync } = require("node:sqlite");
  const dataDir = path.join(__dirname, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "eduswap.db");
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec("PRAGMA foreign_keys = ON;");
  return sqliteDb;
}

function toSqliteQuery(sql) {
  return sql.replace(/\$(\d+)/g, "?");
}

async function queryAll(sql, params = []) {
  if (hasDatabaseUrl) {
    const res = await pgPool.query(sql, params);
    return res.rows;
  }
  const stmt = getSqliteDb().prepare(toSqliteQuery(sql));
  return stmt.all(...params);
}

async function queryOne(sql, params = []) {
  const rows = await queryAll(sql, params);
  return rows[0] || null;
}

async function executeInsert(sqlPg, sqlSqlite, params = []) {
  if (hasDatabaseUrl) {
    const res = await pgPool.query(sqlPg, params);
    return res.rows[0];
  }
  const db = getSqliteDb();
  const stmt = db.prepare(toSqliteQuery(sqlSqlite));
  const info = stmt.run(...params);
  return { id: Number(info.lastInsertRowid) };
}

async function executeRun(sql, params = []) {
  if (hasDatabaseUrl) {
    const res = await pgPool.query(sql, params);
    return { changes: res.rowCount };
  }
  const stmt = getSqliteDb().prepare(toSqliteQuery(sql));
  const info = stmt.run(...params);
  return { changes: Number(info.changes) };
}

async function initDb() {
  if (hasDatabaseUrl) {
    pgPool = createPgPool();
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        college TEXT NOT NULL,
        department TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS listings (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        details TEXT NOT NULL,
        college TEXT NOT NULL,
        swap_for TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'textbook',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS threads (
        id SERIAL PRIMARY KEY,
        listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
        item_title TEXT NOT NULL,
        buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
        sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } else {
    const db = getSqliteDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        college TEXT NOT NULL,
        department TEXT NOT NULL DEFAULT '',
        bio TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        details TEXT NOT NULL,
        college TEXT NOT NULL,
        swap_for TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'textbook',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
        item_title TEXT NOT NULL,
        buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
        sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  await seedInitialData();
}

async function seedInitialData() {
  const existing = await queryOne("SELECT COUNT(*) AS count FROM listings");
  if (Number(existing?.count || 0) > 0) return;

  const demoPasswordHash = await bcrypt.hash("eduswap123", 10);

  const rohan = await createUser({
    name: "Rohan Verma",
    email: "rohan@iitd.ac.in",
    passwordHash: demoPasswordHash,
    college: "IIT Delhi",
    department: "B.Tech Electrical Engineering",
    bio: "Swapping semester 1-4 engineering textbooks and notes.",
  });

  const ananya = await createUser({
    name: "Ananya Rao",
    email: "ananya@nitk.edu.in",
    passwordHash: demoPasswordHash,
    college: "NIT Karnataka",
    department: "B.Tech Physics & Math",
    bio: "Looking for math textbooks and reference guides.",
  });

  const kabir = await createUser({
    name: "Kabir Mehta",
    email: "kabir@bits-pilani.ac.in",
    passwordHash: demoPasswordHash,
    college: "BITS Pilani",
    department: "B.E. Computer Science",
    bio: "Exchanging scientific calculators and CS books.",
  });

  const l1 = await createListing({
    userId: rohan.id,
    title: "Electrical Engineering Basics",
    details: "Chhaya Publication, Semester 1, Good Condition",
    college: "IIT Delhi",
    swapFor: "GNM Nursing Notes or ₹500",
    category: "textbook",
  });

  await createListing({
    userId: ananya.id,
    title: "Study Guide: Physics",
    details: "Reference Material, Like New",
    college: "NIT Karnataka",
    swapFor: "Any Math Textbook",
    category: "notes",
  });

  await createListing({
    userId: kabir.id,
    title: "Casio fx-991EX Scientific Calculator",
    details: "ClassWiz, 1 Year Old, Working Perfectly",
    college: "BITS Pilani",
    swapFor: "Data Structures Textbook or ₹700",
    category: "gadget",
  });

  const thread = await createThread({
    listingId: l1.id,
    itemTitle: l1.title,
    buyerId: ananya.id,
    sellerId: rohan.id,
  });

  await addMessage({
    threadId: thread.id,
    senderId: rohan.id,
    body: "Hey! The Electrical Engineering book is still available near Vindhya Hostel.",
  });
}

async function createUser({ name, email, passwordHash, college, department = "", bio = "" }) {
  const normalizedEmail = email.trim().toLowerCase();
  const inserted = await executeInsert(
    `INSERT INTO users (name, email, password_hash, college, department, bio)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, email, college, department, bio, created_at`,
    `INSERT INTO users (name, email, password_hash, college, department, bio)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [name.trim(), normalizedEmail, passwordHash, college.trim(), department.trim(), bio.trim()]
  );

  if (inserted.email) return inserted;
  return findUserById(inserted.id);
}

async function findUserByEmail(email) {
  return queryOne("SELECT * FROM users WHERE email = $1", [email.trim().toLowerCase()]);
}

async function findUserById(id) {
  return queryOne(
    "SELECT id, name, email, college, department, bio, created_at FROM users WHERE id = $1",
    [id]
  );
}

async function updateUserProfile(id, { name, college, department, bio }) {
  await executeRun(
    `UPDATE users SET name = $1, college = $2, department = $3, bio = $4 WHERE id = $5`,
    [name.trim(), college.trim(), department.trim(), bio.trim(), id]
  );
  return findUserById(id);
}

async function getListings({ q = "", college = "all", category = "all" } = {}) {
  const conditions = [];
  const params = [];

  if (college && college !== "all") {
    params.push(college);
    conditions.push(`l.college = $${params.length}`);
  }
  if (category && category !== "all") {
    params.push(category);
    conditions.push(`l.category = $${params.length}`);
  }
  if (q && q.trim()) {
    params.push(`%${q.trim().toLowerCase()}%`);
    const idx = params.length;
    conditions.push(
      `(LOWER(l.title) LIKE $${idx} OR LOWER(l.details) LIKE $${idx} OR LOWER(l.swap_for) LIKE $${idx} OR LOWER(l.college) LIKE $${idx})`
    );
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  return queryAll(
    `SELECT l.id, l.user_id, l.title, l.details, l.college, l.swap_for, l.category, l.created_at,
            u.name AS owner_name
     FROM listings l
     JOIN users u ON u.id = l.user_id
     ${whereClause}
     ORDER BY l.id DESC`,
    params
  );
}

async function getListingById(id) {
  return queryOne(
    `SELECT l.id, l.user_id, l.title, l.details, l.college, l.swap_for, l.category, l.created_at,
            u.name AS owner_name
     FROM listings l
     JOIN users u ON u.id = l.user_id
     WHERE l.id = $1`,
    [id]
  );
}

async function createListing({ userId, title, details, college, swapFor, category }) {
  const inserted = await executeInsert(
    `INSERT INTO listings (user_id, title, details, college, swap_for, category)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    `INSERT INTO listings (user_id, title, details, college, swap_for, category)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, title.trim(), details.trim(), college.trim(), swapFor.trim(), category]
  );
  return getListingById(inserted.id);
}

async function deleteListing(id, userId) {
  return executeRun("DELETE FROM listings WHERE id = $1 AND user_id = $2", [id, userId]);
}

async function findThread({ listingId, buyerId, sellerId }) {
  return queryOne(
    `SELECT * FROM threads WHERE listing_id = $1 AND buyer_id = $2 AND seller_id = $3`,
    [listingId, buyerId, sellerId]
  );
}

async function createThread({ listingId, itemTitle, buyerId, sellerId }) {
  const inserted = await executeInsert(
    `INSERT INTO threads (listing_id, item_title, buyer_id, seller_id)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    `INSERT INTO threads (listing_id, item_title, buyer_id, seller_id)
     VALUES ($1, $2, $3, $4)`,
    [listingId, itemTitle, buyerId, sellerId]
  );
  if (inserted.item_title) return inserted;
  return queryOne("SELECT * FROM threads WHERE id = $1", [inserted.id]);
}

async function getThreadById(id) {
  return queryOne("SELECT * FROM threads WHERE id = $1", [id]);
}

async function addMessage({ threadId, senderId, body }) {
  const inserted = await executeInsert(
    `INSERT INTO messages (thread_id, sender_id, body)
     VALUES ($1, $2, $3)
     RETURNING *`,
    `INSERT INTO messages (thread_id, sender_id, body)
     VALUES ($1, $2, $3)`,
    [threadId, senderId, body.trim()]
  );
  if (inserted.body) return inserted;
  return queryOne("SELECT * FROM messages WHERE id = $1", [inserted.id]);
}

async function getThreadsForUser(userId) {
  const threads = await queryAll(
    `SELECT t.id, t.listing_id, t.item_title, t.buyer_id, t.seller_id, t.created_at,
            b.name AS buyer_name, b.college AS buyer_college,
            s.name AS seller_name, s.college AS seller_college
     FROM threads t
     JOIN users b ON b.id = t.buyer_id
     JOIN users s ON s.id = t.seller_id
     WHERE t.buyer_id = $1 OR t.seller_id = $1
     ORDER BY t.id DESC`,
    [userId]
  );

  const enriched = [];
  for (const t of threads) {
    const msgs = await queryAll(
      `SELECT id, sender_id, body, created_at FROM messages WHERE thread_id = $1 ORDER BY id ASC`,
      [t.id]
    );
    const isBuyer = Number(t.buyer_id) === Number(userId);
    enriched.push({
      id: t.id,
      listingId: t.listing_id,
      itemTitle: t.item_title,
      peerId: isBuyer ? t.seller_id : t.buyer_id,
      peerName: isBuyer ? t.seller_name : t.buyer_name,
      peerCollege: isBuyer ? t.seller_college : t.buyer_college,
      messages: msgs.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        body: m.body,
        createdAt: m.created_at,
      })),
    });
  }
  return enriched;
}

module.exports = {
  hasDatabaseUrl,
  initDb,
  createUser,
  findUserByEmail,
  findUserById,
  updateUserProfile,
  getListings,
  getListingById,
  createListing,
  deleteListing,
  findThread,
  createThread,
  getThreadById,
  addMessage,
  getThreadsForUser,
};
