const DEFAULT_APP_ORIGIN = "https://rachamimroy.github.io";
const SPREADSHEET_ID = "1oOI5YFHJ2K8fDkMTykxogmslsszNNFZEd1Ol8Nwk6_U";
const LOCALHOST_ORIGINS = new Set(["http://localhost:8000"]);
const MAX_BODY_BYTES = 1024 * 1024;
const RATE_LIMITS = Object.freeze({
  "generate": { limit: 5, windowMs: 60_000 },
  "evaluate": { limit: 30, windowMs: 60_000 },
  "pilot-speech": { limit: 10, windowMs: 60_000 },
  "vocabulary-speech": { limit: 20, windowMs: 60_000 },
  "audio-publish-check": { limit: 5, windowMs: 60_000 },
  "stage-audio": { limit: 30, windowMs: 60_000 },
  "publish-audio": { limit: 10, windowMs: 60_000 },
  "google-login": { limit: 5, windowMs: 60_000 },
  "admin-google-login": { limit: 5, windowMs: 60_000 },
  "lessons": { limit: 60, windowMs: 60_000 },
  "vocabulary": { limit: 60, windowMs: 60_000 },
  "progress-read": { limit: 60, windowMs: 60_000 },
  "save-progress": { limit: 30, windowMs: 60_000 },
  "reset-progress": { limit: 5, windowMs: 60_000 },
});

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  if (origin === (env?.APP_ORIGIN || DEFAULT_APP_ORIGIN)) return true;
  return env?.ENVIRONMENT === "development"
    && env?.ALLOW_LOCALHOST_ORIGIN === "true"
    && LOCALHOST_ORIGINS.has(origin);
}

function cors(origin, env) {
  if (!isAllowedOrigin(origin, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Expose-Headers": "Retry-After",
    "Vary": "Origin",
  };
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status, origin, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin, env) },
  });
}

async function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    throw new HttpError(415, "Content-Type must be application/json");
  }

  const contentLength = request.headers.get("Content-Length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > maxBytes) {
      throw new HttpError(413, "Request body too large");
    }
  }

  if (!request.body) throw new HttpError(400, "Request body is required");
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "Request body too large");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new HttpError(400, "Request body must be valid UTF-8");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function requireKeys(body, required, optional = []) {
  const allowed = new Set(["action", ...required, ...optional]);
  if (Object.keys(body).some(key => !allowed.has(key))) {
    throw new HttpError(400, "Unexpected request field");
  }
  if (required.some(key => !Object.hasOwn(body, key))) {
    throw new HttpError(400, "Missing request field");
  }
}

function stringField(value, name, max, { optional = false } = {}) {
  if (optional && value === undefined) return "";
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new HttpError(400, `Invalid ${name}`);
  }
  return value.trim();
}

function validateBody(body) {
  if (!isRecord(body) || typeof body.action !== "string") {
    throw new HttpError(400, "Invalid request");
  }

  switch (body.action) {
    case "generate":
      requireKeys(body, ["word", "meaning"], ["grammar"]);
      stringField(body.word, "word", 100);
      stringField(body.meaning, "meaning", 200);
      if (body.grammar !== undefined) stringField(body.grammar, "grammar", 200, { optional: true });
      break;
    case "evaluate":
      requireKeys(body, ["word", "acceptedMeanings", "answer"]);
      stringField(body.word, "word", 100);
      stringField(body.answer, "answer", 300);
      if (!Array.isArray(body.acceptedMeanings) || body.acceptedMeanings.length < 1 || body.acceptedMeanings.length > 10) {
        throw new HttpError(400, "Invalid acceptedMeanings");
      }
      body.acceptedMeanings.forEach(value => stringField(value, "accepted meaning", 100));
      break;
    case "pilot-speech":
      requireKeys(body, ["text"]);
      stringField(body.text, "text", 500);
      if (!AUDIO_PILOT_TEXTS.has(body.text.trim())) throw new HttpError(400, "Invalid pilot text");
      break;
    case "vocabulary-speech":
      requireKeys(body, ["sheet", "id", "kind"]);
      stringField(body.sheet, "sheet", 120);
      stringField(body.id, "id", 160);
      if (!["word", "sentence"].includes(body.kind)) throw new HttpError(400, "Invalid kind");
      break;
    case "audio-publish-check":
      requireKeys(body, []);
      break;
    case "stage-audio":
      requireKeys(body, ["id", "kind", "audioBase64"]);
      validateAudioTarget(body);
      if (typeof body.audioBase64 !== "string" || body.audioBase64.length < 16 || body.audioBase64.length > 900_000 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.audioBase64)) {
        throw new HttpError(400, "Invalid audio data");
      }
      break;
    case "publish-audio":
      requireKeys(body, ["files"]);
      if (!Array.isArray(body.files) || body.files.length < 1 || body.files.length > 20) throw new HttpError(400, "Invalid file list");
      {
        const paths = new Set();
        for (const file of body.files) {
          if (!isRecord(file) || Object.keys(file).some(key => !["id", "kind", "sha"].includes(key))) throw new HttpError(400, "Invalid file");
          validateAudioTarget(file);
          if (typeof file.sha !== "string" || !/^[a-f0-9]{40}$/.test(file.sha)) throw new HttpError(400, "Invalid blob");
          const path = audioPath(file);
          if (paths.has(path)) throw new HttpError(400, "Duplicate audio path");
          paths.add(path);
        }
      }
      break;
    case "admin-google-login":
      requireKeys(body, ["credential"]);
      stringField(body.credential, "credential", 5000);
      break;
    case "google-login":
      requireKeys(body, ["credential"], ["anonymousUserId"]);
      stringField(body.credential, "credential", 5000);
      if (body.anonymousUserId !== undefined && body.anonymousUserId !== "" && (typeof body.anonymousUserId !== "string" || !/^[a-f0-9]{32}$/i.test(body.anonymousUserId))) {
        throw new HttpError(400, "Invalid anonymous user code");
      }
      break;
    case "progress-read":
      requireKeys(body, [], ["userId", "sessionToken"]);
      if (body.userId !== undefined && body.userId !== "" && (typeof body.userId !== "string" || !/^[a-f0-9]{32}$/i.test(body.userId))) {
        throw new HttpError(400, "Invalid user code");
      }
      if (body.sessionToken !== undefined && body.sessionToken !== "" && (typeof body.sessionToken !== "string" || !/^[a-f0-9]{64}$/i.test(body.sessionToken))) {
        throw new HttpError(400, "Invalid session token");
      }
      if (!body.userId && !body.sessionToken) throw new HttpError(400, "User identity is required");
      break;
    case "save-progress":
      requireKeys(body, ["state"], ["userId", "sessionToken"]);
      if (body.userId !== undefined && body.userId !== "" && (typeof body.userId !== "string" || !/^[a-f0-9]{32}$/i.test(body.userId))) {
        throw new HttpError(400, "Invalid user code");
      }
      if (body.sessionToken !== undefined && body.sessionToken !== "" && (typeof body.sessionToken !== "string" || !/^[a-f0-9]{64}$/i.test(body.sessionToken))) {
        throw new HttpError(400, "Invalid session token");
      }
      if (!body.userId && !body.sessionToken) throw new HttpError(400, "User identity is required");
      if (!isRecord(body.state) || JSON.stringify(body.state).length > 900_000) {
        throw new HttpError(400, "Invalid progress state");
      }
      break;
    case "reset-progress":
      requireKeys(body, [], ["userId", "sessionToken"]);
      if (body.userId !== undefined && body.userId !== "" && (typeof body.userId !== "string" || !/^[a-f0-9]{32}$/i.test(body.userId))) {
        throw new HttpError(400, "Invalid user code");
      }
      if (body.sessionToken !== undefined && body.sessionToken !== "" && (typeof body.sessionToken !== "string" || !/^[a-f0-9]{64}$/i.test(body.sessionToken))) {
        throw new HttpError(400, "Invalid session token");
      }
      if (!body.userId && !body.sessionToken) throw new HttpError(400, "User identity is required");
      break;
    default:
      throw new HttpError(400, "Unknown action");
  }
  return body;
}

let lastRateLimitCleanup = 0;

async function enforceRateLimit(env, action, request, now = Date.now()) {
  const policy = RATE_LIMITS[action];
  if (!policy) throw new HttpError(400, "Unknown action");
  if (!env.DB) throw new HttpError(503, "Rate limiting is unavailable");

  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS api_rate_limits (
      rate_key TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      request_count INTEGER NOT NULL
    )
  `).run();

  const clientAddress = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clientAddress)));
  const clientKey = [...digest].map(value => value.toString(16).padStart(2, "0")).join("");
  const rateKey = `${action}:${clientKey}`;
  const windowStart = Math.floor(now / policy.windowMs) * policy.windowMs;
  const row = await env.DB.prepare(`
    INSERT INTO api_rate_limits (rate_key, window_start, request_count)
    VALUES (?, ?, 1)
    ON CONFLICT(rate_key) DO UPDATE SET
      request_count = CASE
        WHEN api_rate_limits.window_start = excluded.window_start THEN api_rate_limits.request_count + 1
        ELSE 1
      END,
      window_start = excluded.window_start
    RETURNING request_count
  `).bind(rateKey, windowStart).first();

  if (now - lastRateLimitCleanup > 60 * 60 * 1000) {
    lastRateLimitCleanup = now;
    await env.DB.prepare("DELETE FROM api_rate_limits WHERE window_start < ?")
      .bind(now - 24 * 60 * 60 * 1000).run();
  }

  const count = Number(row?.request_count || 0);
  if (count > policy.limit) {
    const retryAfter = Math.max(1, Math.ceil((windowStart + policy.windowMs - now) / 1000));
    throw new HttpError(429, `Rate limit exceeded. Retry in ${retryAfter} seconds.`);
  }
}

function safeTokenMatch(received, expected) {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] || 0) ^ (b[i] || 0);
  return difference === 0;
}

function adminEmail(env) {
  return String(env.ADMIN_GOOGLE_EMAIL || "").trim().toLowerCase();
}

async function hashAdminSession(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map(value => value.toString(16).padStart(2, "0")).join("");
}

async function ensureAdminSessions(env) {
  if (!env.DB) throw new HttpError(503, "Admin access is unavailable");
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at TEXT NOT NULL
    )
  `).run();
}

async function adminGoogleLogin(env, credential) {
  const allowed = adminEmail(env);
  if (!allowed) throw new HttpError(503, "Admin Google login is not configured");
  let profile;
  try {
    profile = await verifyGoogleCredential(credential);
  } catch {
    throw new HttpError(401, "Google sign-in could not be verified");
  }
  const verified = profile.email_verified === true || profile.email_verified === "true";
  if (!verified || String(profile.email || "").trim().toLowerCase() !== allowed) {
    throw new HttpError(403, "This Google account is not authorized");
  }
  await ensureAdminSessions(env);
  const sessionToken = randomHex(32);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await env.DB.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?")
    .bind(new Date().toISOString()).run();
  await env.DB.prepare("INSERT INTO admin_sessions (token_hash, email, expires_at) VALUES (?, ?, ?)")
    .bind(await hashAdminSession(sessionToken), allowed, expiresAt).run();
  return { sessionToken, expiresAt };
}

async function requireAdmin(request, env, allowLegacy = true) {
  const header = request.headers.get("Authorization") || "";
  const match = /^Bearer ([A-Za-z0-9_-]{32,256})$/.exec(header);
  if (!match) throw new HttpError(401, "Unauthorized");
  // Keep the existing token available for the audio pilot and older tools.
  const legacy = typeof env.ADMIN_TOKEN === "string" ? env.ADMIN_TOKEN : "";
  if (allowLegacy && legacy.length >= 32 && legacy.length <= 256 && safeTokenMatch(match[1], legacy)) return;
  const allowed = adminEmail(env);
  if (!allowed || !/^[a-f0-9]{64}$/.test(match[1])) throw new HttpError(401, "Unauthorized");
  await ensureAdminSessions(env);
  const row = await env.DB.prepare(
    "SELECT email FROM admin_sessions WHERE token_hash = ? AND expires_at > ?"
  ).bind(await hashAdminSession(match[1]), new Date().toISOString()).first();
  if (!row || row.email !== allowed) throw new HttpError(401, "Unauthorized");
}


const GOOGLE_CLIENT_ID = "174097869132-96j8tu8po9hot556h35d92267gb52mc2.apps.googleusercontent.com";
const AUDIO_PILOT_TEXTS = new Set([
  "جُزْء",
  "هَادَا جُزْء مُهِمّ مِنَ الدَّرْس.",
  "اِسْتِمْرَار",
  "اِسْتِمْرَار الشُّغْل بِدُّه صَبْر.",
  "إِبْدَاع",
  "عِنْدَهَا إِبْدَاع بِالتَّصْمِيم.",
  "حَادِث طُرُق",
  "صَار حَادِث طُرُق قُرْب البَلَد.",
  "سَيَّارَة إِسْعَاف",
  "وِصْلِت سَيَّارَة إِسْعَاف بِسُرْعَة.",
]);

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], next = text[i + 1];
    if (c === '"' && quoted && next === '"') { cell += '"'; i++; }
    else if (c === '"') quoted = !quoted;
    else if (c === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && next === "\n") i++;
      row.push(cell);
      if (row.some(value => value !== "")) rows.push(row);
      row = []; cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some(value => value !== "")) rows.push(row);
  return rows;
}

async function fetchSheet(sheet) {
  const source = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}`;
  const response = await fetch(source);
  if (!response.ok) throw new Error(`Could not load sheet: ${sheet}`);
  return response.text();
}

async function activeLessonSheets() {
  const rows = parseCsv(await fetchSheet("Lessons"));
  if (rows.length < 2) return new Set();
  const headers = rows[0].map(value => value.trim().toLowerCase());
  const sheetColumn = headers.indexOf("sheet");
  const activeColumn = headers.indexOf("active");
  return new Set(rows.slice(1).filter(row => {
    const active = String(row[activeColumn] || "").trim().toUpperCase();
    return sheetColumn >= 0 && activeColumn >= 0 && !["FALSE", "0", "NO"].includes(active);
  }).map(row => String(row[sheetColumn] || "").trim()).filter(Boolean));
}


function clean(value, max = 500) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

const USER_ID_PATTERN = /^[a-f0-9]{32}$/;
const SESSION_TOKEN_PATTERN = /^[a-f0-9]{64}$/;

async function ensureProgressTable(env) {
  if (!env.DB) throw new Error("D1 binding DB is missing");
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT PRIMARY KEY,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `).run();
}

async function ensureAuthTables(env) {
  await ensureProgressTable(env);
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      email TEXT,
      name TEXT,
      picture TEXT,
      updated_at TEXT NOT NULL
    )
  `).run();
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `).run();
}

function randomHex(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
}

async function googleUserId(sub) {
  const data = new TextEncoder().encode(`google:${sub}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return `google_${[...digest].map(value => value.toString(16).padStart(2, "0")).join("")}`;
}

async function verifyGoogleCredential(credential) {
  const token = clean(credential, 5000);
  if (!token) throw new Error("Missing Google credential");
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
  const profile = await response.json();
  if (!response.ok) throw new Error("Google sign-in could not be verified");
  const issuerOk = profile.iss === "accounts.google.com" || profile.iss === "https://accounts.google.com";
  if (!issuerOk || profile.aud !== GOOGLE_CLIENT_ID || !profile.sub || Number(profile.exp || 0) * 1000 <= Date.now()) {
    throw new Error("Invalid Google credential");
  }
  return profile;
}

async function resolveProgressUser(env, userIdValue, sessionTokenValue) {
  const sessionToken = clean(sessionTokenValue, 64).toLowerCase();
  if (sessionTokenValue) {
    if (!SESSION_TOKEN_PATTERN.test(sessionToken)) throw new HttpError(401, "Invalid session");
  }
  if (SESSION_TOKEN_PATTERN.test(sessionToken)) {
    await ensureAuthTables(env);
    const row = await env.DB.prepare(
      "SELECT user_id FROM auth_sessions WHERE token = ? AND expires_at > ?"
    ).bind(sessionToken, new Date().toISOString()).first();
    if (row?.user_id) return row.user_id;
    throw new Error("Session expired");
  }
  const anonymousUserId = validUserId(userIdValue);
  if (anonymousUserId) return anonymousUserId;
  throw new Error("Invalid user code");
}

function mergeWordProgress(first, second) {
  if (!first) return second;
  if (!second) return first;
  const firstTime = Date.parse(first.updatedAt || "") || 0;
  const secondTime = Date.parse(second.updatedAt || "") || 0;
  if (firstTime || secondTime) return secondTime > firstTime ? second : first;
  if (first.status === "retry" || second.status === "retry") {
    const candidates = [first, second].filter(value => value.status === "retry");
    return candidates.sort((a, b) => (a.successes || 0) - (b.successes || 0))[0];
  }
  return first.status === "known" ? first : second;
}

function mergeProgressStates(first, second) {
  if (!first) return second;
  if (!second) return first;
  const firstTime = Date.parse(first.savedAt || "") || 0;
  const secondTime = Date.parse(second.savedAt || "") || 0;
  const newer = secondTime > firstTime ? second : first;
  const merged = structuredClone(newer);
  merged.progress = {};
  const ids = new Set([...Object.keys(first.progress || {}), ...Object.keys(second.progress || {})]);
  for (const id of ids) merged.progress[id] = mergeWordProgress(first.progress?.[id], second.progress?.[id]);
  merged.sessionNumber = Math.max(first.sessionNumber || 0, second.sessionNumber || 0);
  merged.savedAt = new Date(Math.max(firstTime, secondTime, Date.now())).toISOString();
  return merged;
}

async function signInWithGoogle(env, credential, anonymousUserIdValue) {
  await ensureAuthTables(env);
  const google = await verifyGoogleCredential(credential);
  const userId = await googleUserId(google.sub);
  const now = new Date();
  const nowIso = now.toISOString();
  await env.DB.prepare(`
    INSERT INTO user_profiles (user_id, email, name, picture, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      email = excluded.email,
      name = excluded.name,
      picture = excluded.picture,
      updated_at = excluded.updated_at
  `).bind(userId, clean(google.email, 320), clean(google.name, 200), clean(google.picture, 1000), nowIso).run();

  const anonymousUserId = validUserId(anonymousUserIdValue);
  if (anonymousUserId && anonymousUserId !== userId) {
    const anonymousRow = await env.DB.prepare(
      "SELECT state_json, updated_at FROM user_progress WHERE user_id = ?"
    ).bind(anonymousUserId).first();
    const googleRow = await env.DB.prepare(
      "SELECT state_json, updated_at FROM user_progress WHERE user_id = ?"
    ).bind(userId).first();
    if (anonymousRow) {
      const anonymousState = JSON.parse(anonymousRow.state_json);
      const googleState = googleRow ? JSON.parse(googleRow.state_json) : null;
      const mergedState = mergeProgressStates(googleState, anonymousState);
      await env.DB.prepare(`
        INSERT INTO user_progress (user_id, state_json, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at
      `).bind(userId, JSON.stringify(mergedState), new Date().toISOString()).run();
    }
    if (anonymousRow) await env.DB.prepare("DELETE FROM user_progress WHERE user_id = ?").bind(anonymousUserId).run();
  }

  const sessionToken = randomHex(32);
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO auth_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).bind(sessionToken, userId, expiresAt, nowIso).run();
  return {
    sessionToken,
    expiresAt,
    profile: { email: google.email || "", name: google.name || "", picture: google.picture || "" },
  };
}

function validUserId(value) {
  const userId = clean(value, 32).toLowerCase();
  return USER_ID_PATTERN.test(userId) ? userId : "";
}

async function loadProgress(env, userId) {
  await ensureProgressTable(env);
  const row = await env.DB.prepare(
    "SELECT state_json, updated_at FROM user_progress WHERE user_id = ?"
  ).bind(userId).first();
  if (!row) return { found: false, state: null };
  return { found: true, state: JSON.parse(row.state_json), updatedAt: row.updated_at };
}

async function saveProgress(env, userId, state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("Invalid progress state");
  await ensureProgressTable(env);
  const existingRow = await env.DB.prepare(
    "SELECT state_json FROM user_progress WHERE user_id = ?"
  ).bind(userId).first();
  let existingState = null;
  if (existingRow?.state_json) {
    try {
      existingState = JSON.parse(existingRow.state_json);
    } catch (error) {
      console.error("Could not parse existing progress state", error);
    }
  }
  // Progress is synced from more than one browser/device. Never let a stale or
  // empty full-state upload erase newer per-word results already stored in D1.
  // Explicit deletion remains the responsibility of resetProgress().
  const mergedState = mergeProgressStates(existingState, state) || state;
  const stateJson = JSON.stringify(mergedState);
  if (stateJson.length > 900000) throw new Error("Progress state is too large");
  const updatedAt = new Date().toISOString();
  await env.DB.prepare(`
    INSERT INTO user_progress (user_id, state_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      state_json = excluded.state_json,
      updated_at = excluded.updated_at
  `).bind(userId, stateJson, updatedAt).run();
  return { ok: true, updatedAt, state: mergedState };
}

async function resetProgress(env, userId) {
  await ensureProgressTable(env);
  await env.DB.prepare("DELETE FROM user_progress WHERE user_id = ?").bind(userId).run();
  return { ok: true };
}

async function callOpenAI(env, instructions, input, schemaName, schema) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-5-mini",
      instructions,
      input,
      reasoning: { effort: "minimal" },
      max_output_tokens: 1200,
      text: {
        format: {
          type: "json_schema",
          name: schemaName,
          strict: true,
          schema,
        },
      },
    }),
  });

  const data = await response.json();
  if (!response.ok) throw new HttpError(502, "Upstream service unavailable");
  const outputText = data.output
    ?.flatMap(item => item.content || [])
    ?.find(item => item.type === "output_text")?.text;
  if (!outputText) throw new Error("OpenAI returned no text");
  return JSON.parse(outputText);
}

async function generateExample(env, body) {
  const word = clean(body.word, 100);
  const meaning = clean(body.meaning, 200);
  const grammar = clean(body.grammar, 200);
  if (!word || !meaning) throw new Error("Missing word or meaning");

  return callOpenAI(
    env,
    "You are a careful Palestinian Arabic tutor. Use natural Palestinian colloquial Arabic, not Egyptian Arabic or formal MSA unless the supplied word itself is formal. Return only the requested structured data. The example must clearly use the supplied target word or a natural inflected form of it.",
    `Target word: ${word}\nHebrew meaning: ${meaning}\nGrammar: ${grammar || "not supplied"}`,
    "arabic_example",
    {
      type: "object",
      additionalProperties: false,
      properties: {
        sentence: { type: "string" },
        translation: { type: "string" },
        word_transliteration_hebrew: { type: "string" },
      },
      required: ["sentence", "translation", "word_transliteration_hebrew"],
    }
  );
}

function normalizeHebrewAnswer(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0591-\u05C7]/g, "").replace(/[.,!?():-]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

// Staging avoids OpenAI spend and checks only normalized spreadsheet translations.
function evaluateAnswerWithoutAI(body) {
  const answer = normalizeHebrewAnswer(body.answer);
  const accepted = body.acceptedMeanings.map(normalizeHebrewAnswer).filter(Boolean);
  const correct = accepted.includes(answer);
  return { correct, correction: correct ? "" : body.acceptedMeanings.join(" / ") };
}

async function evaluateAnswer(env, body) {
  const word = clean(body.word, 100);
  const accepted = Array.isArray(body.acceptedMeanings)
    ? body.acceptedMeanings.slice(0, 10).map(v => clean(v, 100)).filter(Boolean)
    : [];
  const answer = clean(body.answer, 300);
  if (!word || !accepted.length || !answer) throw new Error("Missing evaluation fields");

  return callOpenAI(
    env,
    "You are a careful Palestinian Arabic tutor checking a Hebrew translation of one Arabic vocabulary item. Accept synonymous Hebrew wording when semantically correct. Ignore harmless spelling and punctuation differences. If the answer is wrong, return a concise accepted correction in Hebrew only. If it is correct, correction must be an empty string. Return only the requested structured data.",
    `Arabic word: ${word}\nAccepted Hebrew meanings: ${accepted.join(" / ")}\nLearner answer: ${answer}`,
    "vocabulary_evaluation",
    {
      type: "object",
      additionalProperties: false,
      properties: {
        correct: { type: "boolean" },
        correction: { type: "string" },
      },
      required: ["correct", "correction"],
    }
  );
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function generatePilotSpeech(env, body) {
  const text = clean(body.text, 500);
  if (!AUDIO_PILOT_TEXTS.has(text)) throw new Error("Text is not part of the audio pilot");
  if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is missing");
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: "cedar",
      input: text,
      instructions: "Speak in natural Palestinian Arabic, clearly and conversationally, slightly slower than normal for a language learner. Preserve the exact wording. Do not translate or add words.",
      response_format: "mp3",
    }),
  });
  if (!response.ok) {
    throw new HttpError(502, "Upstream service unavailable");
  }
  return { audioBase64: arrayBufferToBase64(await response.arrayBuffer()), mimeType: "audio/mpeg" };
}

// Publishing is restricted to MP3 files in the audio directory of this repository.
const AUDIO_GITHUB_API = "https://api.github.com/repos/RachamimRoy/Arabic";
const AUDIO_GITHUB_BRANCH = "main";

function validateAudioTarget(value) {
  if (typeof value.id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(value.id)
      || !["word", "sentence"].includes(value.kind)) {
    throw new HttpError(400, "Invalid audio target");
  }
}

function audioPath(value) {
  return "audio/" + value.id + "-" + value.kind + ".mp3";
}

async function githubAudioRequest(env, path, method = "GET", body) {
  if (!env.GITHUB_AUDIO_TOKEN) throw new HttpError(503, "GitHub audio publishing is not configured");
  let response;
  try {
    response = await fetch(AUDIO_GITHUB_API + path, {
      method,
      headers: {
        "Authorization": "Bearer " + env.GITHUB_AUDIO_TOKEN,
        "Accept": "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "arabic-audio-publisher",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new HttpError(502, "GitHub audio publishing is unavailable");
  }
  if (!response.ok) {
    const error = new HttpError(502, "GitHub audio publishing failed");
    error.githubStatus = response.status;
    throw error;
  }
  return response.json();
}

async function checkAudioPublishing(env) {
  await githubAudioRequest(env, "/git/ref/heads/" + AUDIO_GITHUB_BRANCH);
  // A disposable Git blob verifies write access before any paid speech requests.
  await githubAudioRequest(env, "/git/blobs", "POST", { content: "Cg==", encoding: "base64" });
  return { ready: true };
}

async function stageAudio(env, body) {
  let header;
  try { header = atob(body.audioBase64.slice(0, 12)); } catch { throw new HttpError(400, "Invalid audio data"); }
  if (!header.startsWith("ID3") && !(header.charCodeAt(0) === 255 && (header.charCodeAt(1) & 224) === 224)) {
    throw new HttpError(400, "Expected MP3 audio");
  }
  const blob = await githubAudioRequest(env, "/git/blobs", "POST", { content: body.audioBase64, encoding: "base64" });
  return { sha: blob.sha };
}

async function publishAudio(env, files) {
  const entries = files.map(file => ({ path: audioPath(file), mode: "100644", type: "blob", sha: file.sha }));
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await githubAudioRequest(env, "/git/ref/heads/" + AUDIO_GITHUB_BRANCH);
    const head = ref.object.sha;
    const parent = await githubAudioRequest(env, "/git/commits/" + head);
    const tree = await githubAudioRequest(env, "/git/trees", "POST", { base_tree: parent.tree.sha, tree: entries });
    if (tree.sha === parent.tree.sha) return { commit: head, count: files.length };
    const commit = await githubAudioRequest(env, "/git/commits", "POST", {
      message: "Publish generated vocabulary audio", tree: tree.sha, parents: [head],
    });
    try {
      await githubAudioRequest(env, "/git/refs/heads/" + AUDIO_GITHUB_BRANCH, "PATCH", { sha: commit.sha, force: false });
      return { commit: commit.sha, count: files.length };
    } catch (error) {
      // Rebuild on the latest head if another change landed meanwhile.
      if (![409, 422].includes(error.githubStatus) || attempt === 2) throw error;
    }
  }
  throw new HttpError(502, "GitHub audio publishing failed");
}

function sheetRowById(rows, requestedId) {
  if (rows.length < 2) return null;
  const headers = rows[0].map(value => value.trim().toLowerCase());
  const idColumn = headers.indexOf("id");
  const arabicColumn = headers.indexOf("arabic");
  const exampleColumn = headers.indexOf("example");
  const activeColumn = headers.indexOf("active");
  if (idColumn < 0 || arabicColumn < 0) return null;
  const row = rows.slice(1).find(value => String(value[idColumn] || "").trim() === requestedId);
  if (!row) return null;
  const active = activeColumn < 0 ? "TRUE" : String(row[activeColumn] || "").trim().toUpperCase();
  if (["FALSE", "0", "NO"].includes(active)) return null;
  return {
    word: clean(row[arabicColumn], 500),
    sentence: exampleColumn < 0 ? "" : clean(row[exampleColumn], 500),
  };
}

async function generateVocabularySpeech(env, body) {
  const sheet = clean(body.sheet, 120);
  const id = clean(body.id, 160);
  const kind = clean(body.kind, 20);
  if (!sheet || !id || !["word", "sentence"].includes(kind)) throw new Error("Missing or invalid audio fields");
  if (!(await activeLessonSheets()).has(sheet)) throw new Error("Unknown or inactive lesson");
  const item = sheetRowById(parseCsv(await fetchSheet(sheet)), id);
  if (!item) throw new Error("Vocabulary item was not found");
  const text = kind === "word" ? item.word : item.sentence;
  if (!text) throw new Error("This item has no text for the requested audio");
  if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is missing");
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: "cedar",
      input: text,
      instructions: "Speak in natural Palestinian Arabic, clearly and conversationally, slightly slower than normal for a language learner. Preserve the exact wording. Do not translate or add words.",
      response_format: "mp3",
    }),
  });
  if (!response.ok) {
    throw new HttpError(502, "Upstream service unavailable");
  }
  return { id, kind, audioBase64: arrayBufferToBase64(await response.arrayBuffer()), mimeType: "audio/mpeg" };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const originAllowed = !origin || isAllowedOrigin(origin, env);
    if (!originAllowed) return json({ error: "Origin not allowed" }, 403, "", env);

    if (request.method === "OPTIONS") {
      if (!origin || !isAllowedOrigin(origin, env)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors(origin, env) });
    }

    const url = new URL(request.url);
    try {
      if (request.method === "GET") {
        const action = url.searchParams.get("action");
        if (action === "lessons" || action === "vocabulary") {
          if (origin && !isAllowedOrigin(origin, env)) throw new HttpError(403, "Origin not allowed");
          await enforceRateLimit(env, action, request);
          const sheet = action === "lessons" ? "Lessons" : url.searchParams.get("sheet");
          if (!sheet || sheet.length > 120) throw new HttpError(400, "Invalid sheet");
          if (action === "vocabulary" && !(await activeLessonSheets()).has(sheet)) {
            throw new HttpError(400, "Unknown or inactive lesson");
          }
          const csv = await fetchSheet(sheet);
          return new Response(csv, {
            headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=60", ...cors(origin, env) },
          });
        }
        if (action === "progress") throw new HttpError(405, "Method not allowed");
        return json({ ok: true, service: "arabic-app-api", version: "17.7-security" }, 200, origin, env);
      }

      if (request.method !== "POST") throw new HttpError(405, "Method not allowed");
      const body = validateBody(await readJsonBody(request));
      const action = body.action;
      if (["pilot-speech", "vocabulary-speech"].includes(action)) await requireAdmin(request, env);
      if (["audio-publish-check", "stage-audio", "publish-audio"].includes(action)) await requireAdmin(request, env, false);
      await enforceRateLimit(env, action, request);

      let result;
      if (action === "generate") result = await generateExample(env, body);
      else if (action === "evaluate") result = env.DISABLE_OPENAI === "true" ? evaluateAnswerWithoutAI(body) : await evaluateAnswer(env, body);
      else if (action === "pilot-speech") result = await generatePilotSpeech(env, body);
      else if (action === "vocabulary-speech") result = await generateVocabularySpeech(env, body);
      else if (action === "audio-publish-check") result = await checkAudioPublishing(env);
      else if (action === "stage-audio") result = await stageAudio(env, body);
      else if (action === "publish-audio") result = await publishAudio(env, body.files);
      else if (action === "admin-google-login") result = await adminGoogleLogin(env, body.credential);
      else if (action === "google-login") result = await signInWithGoogle(env, body.credential, body.anonymousUserId);
      else if (action === "progress-read") {
        const userId = await resolveProgressUser(env, body.userId, body.sessionToken);
        result = await loadProgress(env, userId);
      } else if (action === "save-progress") {
        const userId = await resolveProgressUser(env, body.userId, body.sessionToken);
        result = await saveProgress(env, userId, body.state);
      } else if (action === "reset-progress") {
        const userId = await resolveProgressUser(env, body.userId, body.sessionToken);
        result = await resetProgress(env, userId);
      }

      return json(result, 200, origin, env);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (error instanceof HttpError && error.status === 429) {
        const match = /Retry in (\d+) seconds/.exec(error.message);
        const headers = { "Retry-After": match?.[1] || "60", ...cors(origin, env) };
        return new Response(JSON.stringify({ error: "Rate limit exceeded" }), {
          status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
        });
      }
      if (!(error instanceof HttpError)) console.error("Worker request failed", { method: request.method });
      const message = error instanceof HttpError ? error.message : "Request failed";
      return json({ error: message }, status, origin, env);
    }
  },
};
