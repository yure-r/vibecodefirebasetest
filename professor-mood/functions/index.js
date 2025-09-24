import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import express from "express";
import cors from "cors";

admin.initializeApp();
const db = admin.firestore();

// --- Auth middleware: verify Firebase ID token ---
async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer (.+)$/i);
    if (!match) return res.status(401).json({ error: "Missing or invalid Authorization header" });
    const idToken = match[1];
    const decoded = await admin.auth().verifyIdToken(idToken);
    req.uid = decoded.uid;
    next();
  } catch (e) {
    console.error(e);
    res.status(401).json({ error: "Invalid token" });
  }
}

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());
app.use(authMiddleware);

// Utilities
const now = admin.firestore.FieldValue.serverTimestamp;

// ------------ ANNOYANCES ------------
app.get("/annoyances", async (req, res) => {
  try {
    const { course, minIntensity } = req.query;
    let q = db.collection("users").doc(req.uid).collection("annoyances").orderBy("createdAt", "desc");

    if (course) q = q.where("course", "==", String(course));
    if (minIntensity) q = q.where("intensity", ">=", Number(minIntensity));

    const snap = await q.get();
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to fetch annoyances" });
  }
});

app.post("/annoyances", async (req, res) => {
  try {
    const { text, course = "", intensity = 3 } = req.body || {};
    if (!text) return res.status(400).json({ error: "text is required" });

    const ref = await db.collection("users").doc(req.uid).collection("annoyances").add({
      text, course, intensity,
      createdAt: now(), updatedAt: now()
    });

    const doc = await ref.get();
    res.status(201).json({ id: ref.id, ...doc.data() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to add annoyance" });
  }
});

app.patch("/annoyances/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body, updatedAt: now() };
    const ref = db.collection("users").doc(req.uid).collection("annoyances").doc(id);
    await ref.update(updates);
    const doc = await ref.get();
    res.json({ id: doc.id, ...doc.data() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to update annoyance" });
  }
});

app.delete("/annoyances/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection("users").doc(req.uid).collection("annoyances").doc(id).delete();
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to delete annoyance" });
  }
});

// ------------ HOMEWORK ------------
app.get("/homework", async (req, res) => {
  try {
    const { status, course } = req.query;
    let q = db.collection("users").doc(req.uid).collection("homework").orderBy("createdAt", "desc");
    if (status) q = q.where("status", "==", String(status));
    if (course) q = q.where("course", "==", String(course));

    const snap = await q.get();
    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to fetch homework" });
  }
});

app.post("/homework", async (req, res) => {
  try {
    const { title, course = "", dueDate = null, status = "todo", notes = "" } = req.body || {};
    if (!title) return res.status(400).json({ error: "title is required" });

    const due = dueDate ? new Date(dueDate) : null;

    const ref = await db.collection("users").doc(req.uid).collection("homework").add({
      title, course, dueDate: due ? admin.firestore.Timestamp.fromDate(due) : null,
      status, notes, createdAt: now(), updatedAt: now()
    });

    const doc = await ref.get();
    res.status(201).json({ id: ref.id, ...doc.data() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to add homework" });
  }
});

app.patch("/homework/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body, updatedAt: now() };

    // Normalize dueDate if present
    if (updates.dueDate) {
      const d = new Date(updates.dueDate);
      updates.dueDate = admin.firestore.Timestamp.fromDate(d);
    }

    const ref = db.collection("users").doc(req.uid).collection("homework").doc(id);
    await ref.update(updates);
    const doc = await ref.get();
    res.json({ id: doc.id, ...doc.data() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to update homework" });
  }
});

app.delete("/homework/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection("users").doc(req.uid).collection("homework").doc(id).delete();
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to delete homework" });
  }
});

// Export one HTTPS function with the Express app mounted at /api
export const api = functions.https.onRequest(app);
