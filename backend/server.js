const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("./db");

const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "eduswap-dev-secret-change-in-railway";

const app = express();

const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const isLocal =
        origin.startsWith("http://localhost:") ||
        origin.startsWith("http://127.0.0.1:");
      const isGithubPages = /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin);
      if (isLocal || isGithubPages || extraOrigins.includes(origin) || extraOrigins.includes("*")) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
  })
);

app.use(express.json());

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Please log in to continue." });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await db.findUserById(payload.id);
    if (!user) {
      return res.status(401).json({ error: "Account not found." });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please log in again." });
  }
}

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    database: db.hasDatabaseUrl ? "postgres" : "sqlite",
  });
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, college, department = "", bio = "" } = req.body || {};
    if (!name || !email || !password || !college) {
      return res.status(400).json({ error: "Name, email, password, and college are required." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    const existing = await db.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await db.createUser({ name, email, passwordHash, college, department, bio });
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Failed to register account." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const userRow = await db.findUserByEmail(email);
    if (!userRow) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const matches = await bcrypt.compare(String(password), userRow.password_hash);
    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      college: userRow.college,
      department: userRow.department,
      bio: userRow.bio,
      created_at: userRow.created_at,
    };
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Failed to sign in." });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.put("/api/profile", requireAuth, async (req, res) => {
  try {
    const { name, college, department = "", bio = "" } = req.body || {};
    if (!name || !college) {
      return res.status(400).json({ error: "Name and college are required." });
    }
    const user = await db.updateUserProfile(req.user.id, { name, college, department, bio });
    res.json({ user });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

app.get("/api/listings", async (req, res) => {
  try {
    const { q = "", college = "all", category = "all" } = req.query;
    const listings = await db.getListings({ q, college, category });
    res.json({ listings });
  } catch (err) {
    console.error("Get listings error:", err);
    res.status(500).json({ error: "Failed to load listings." });
  }
});

app.post("/api/listings", requireAuth, async (req, res) => {
  try {
    const { title, details, college, swapFor, category = "textbook" } = req.body || {};
    if (!title || !details || !college || !swapFor) {
      return res.status(400).json({ error: "All listing fields are required." });
    }
    const allowedCategories = ["textbook", "notes", "gadget"];
    const safeCategory = allowedCategories.includes(category) ? category : "textbook";
    const listing = await db.createListing({
      userId: req.user.id,
      title,
      details,
      college,
      swapFor,
      category: safeCategory,
    });
    res.status(201).json({ listing });
  } catch (err) {
    console.error("Create listing error:", err);
    res.status(500).json({ error: "Failed to create listing." });
  }
});

app.delete("/api/listings/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await db.deleteListing(id, req.user.id);
    if (!result.changes) {
      return res.status(404).json({ error: "Listing not found or not owned by you." });
    }
    res.json({ deleted: true });
  } catch (err) {
    console.error("Delete listing error:", err);
    res.status(500).json({ error: "Failed to delete listing." });
  }
});

app.get("/api/threads", requireAuth, async (req, res) => {
  try {
    const threads = await db.getThreadsForUser(req.user.id);
    res.json({ threads });
  } catch (err) {
    console.error("Get threads error:", err);
    res.status(500).json({ error: "Failed to load messages." });
  }
});

app.post("/api/threads", requireAuth, async (req, res) => {
  try {
    const { listingId, message } = req.body || {};
    if (!listingId || !message || !String(message).trim()) {
      return res.status(400).json({ error: "Listing and message text are required." });
    }

    const listing = await db.getListingById(Number(listingId));
    if (!listing) {
      return res.status(404).json({ error: "Listing not found." });
    }
    if (Number(listing.user_id) === Number(req.user.id)) {
      return res.status(400).json({ error: "You cannot message yourself on your own listing." });
    }

    let thread = await db.findThread({
      listingId: listing.id,
      buyerId: req.user.id,
      sellerId: listing.user_id,
    });

    if (!thread) {
      thread = await db.createThread({
        listingId: listing.id,
        itemTitle: listing.title,
        buyerId: req.user.id,
        sellerId: listing.user_id,
      });
    }

    await db.addMessage({
      threadId: thread.id,
      senderId: req.user.id,
      body: String(message),
    });

    const threads = await db.getThreadsForUser(req.user.id);
    const updated = threads.find((t) => Number(t.id) === Number(thread.id));
    res.status(201).json({ thread: updated });
  } catch (err) {
    console.error("Create thread error:", err);
    res.status(500).json({ error: "Failed to send swap request." });
  }
});

app.post("/api/threads/:id/messages", requireAuth, async (req, res) => {
  try {
    const threadId = Number(req.params.id);
    const { body } = req.body || {};
    if (!body || !String(body).trim()) {
      return res.status(400).json({ error: "Message cannot be empty." });
    }

    const thread = await db.getThreadById(threadId);
    if (!thread) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    const isParticipant =
      Number(thread.buyer_id) === Number(req.user.id) ||
      Number(thread.seller_id) === Number(req.user.id);
    if (!isParticipant) {
      return res.status(403).json({ error: "Not authorized for this conversation." });
    }

    const msg = await db.addMessage({
      threadId,
      senderId: req.user.id,
      body: String(body),
    });
    res.status(201).json({ message: msg });
  } catch (err) {
    console.error("Add message error:", err);
    res.status(500).json({ error: "Failed to send message." });
  }
});

db.initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(
        `EduSwap API listening on port ${PORT} (${db.hasDatabaseUrl ? "PostgreSQL" : "Local SQLite"})`
      );
    });
  })
  .catch((err) => {
    console.error("Database initialization failed:", err);
    process.exit(1);
  });
