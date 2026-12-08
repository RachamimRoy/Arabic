import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workerSource = await readFile(new URL("../api-worker.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(workerSource).toString("base64");
const { default: worker } = await import(moduleUrl);

const adminToken = "a".repeat(64);
const allowedOrigin = "https://rachamimroy.github.io";
let originalFetch;

function mockDb(requestCount = 1) {
  return {
    prepare(sql) {
      const statement = {
        async run() { return { success: true }; },
        async first() {
          return sql.includes("RETURNING request_count") ? { request_count: requestCount } : null;
        },
      };
      return { ...statement, bind() { return statement; } };
    },
  };
}

function post(body, { origin = allowedOrigin, headers = {}, bodyText } = {}) {
  const requestHeaders = new Headers({
    "Content-Type": "application/json",
    "CF-Connecting-IP": "203.0.113.5",
    ...headers,
  });
  if (origin) requestHeaders.set("Origin", origin);
  const content = bodyText ?? JSON.stringify(body);
  return new Request("https://worker.example/api", {
    method: "POST",
    headers: requestHeaders,
    body: content,
  });
}

beforeEach(() => { originalFetch = globalThis.fetch; });
afterEach(() => { globalThis.fetch = originalFetch; });

test("rejects an unapproved Origin without CORS headers", async () => {
  const response = await worker.fetch(post({ action: "evaluate" }, { origin: "https://attacker.example" }), { DB: mockDb() });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});

test("serves the vocabulary list to the app origin", async () => {
  let requestedUrl = "";
  globalThis.fetch = async url => {
    requestedUrl = String(url);
    return new Response("Sheet,Active\\nLesson 1,TRUE", { status: 200 });
  };
  const request = new Request("https://worker.example/api?action=lessons", {
    headers: { Origin: allowedOrigin, "CF-Connecting-IP": "203.0.113.5" },
  });
  const response = await worker.fetch(request, { DB: mockDb() });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.equal(requestedUrl.includes("1oOI5YFHJ2K8fDkMTykxogmslsszNNFZEd1Ol8Nwk6_U"), true);
});

test("only enables localhost CORS in an explicitly marked development environment", async () => {
  const request = new Request("https://worker.example/api", {
    method: "OPTIONS",
    headers: { Origin: "http://localhost:8000" },
  });
  const denied = await worker.fetch(request, { ENVIRONMENT: "production", ALLOW_LOCALHOST_ORIGIN: "true" });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("Access-Control-Allow-Origin"), null);

  const allowed = await worker.fetch(request, { ENVIRONMENT: "development", ALLOW_LOCALHOST_ORIGIN: "true" });
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "http://localhost:8000");
});

test("rejects oversized requests before parsing JSON", async () => {
  const response = await worker.fetch(post({}, { headers: { "Content-Length": "1048577" } }), {});
  assert.equal(response.status, 413);
  const streamed = await worker.fetch(post({}, { bodyText: " ".repeat(1048577) }), {});
  assert.equal(streamed.status, 413);
});

test("validates action fields and rejects unexpected fields", async () => {
  const response = await worker.fetch(post({ action: "evaluate", word: "x", acceptedMeanings: ["meaning"], answer: "answer", extra: true }), { DB: mockDb() });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
});

test("rejects incorrectly typed reset credentials", async () => {
  const response = await worker.fetch(post({ action: "reset-progress", userId: 123 }), { DB: mockDb() });
  assert.equal(response.status, 400);
});

test("audio generation requires ADMIN_TOKEN and does not call the provider when missing", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("should not call provider"); };
  const response = await worker.fetch(post({ action: "pilot-speech", text: "جُزْء" }), { DB: mockDb() });
  assert.equal(response.status, 503);
  assert.equal(called, false);
});

test("bulk vocabulary audio also requires ADMIN_TOKEN", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("should not call provider"); };
  const response = await worker.fetch(post({ action: "vocabulary-speech", sheet: "lesson", id: "item-1", kind: "word" }), { DB: mockDb() });
  assert.equal(response.status, 503);
  assert.equal(called, false);
});

test("valid ADMIN_TOKEN is required for pilot audio generation", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response("{}", { status: 200 }); };
  const response = await worker.fetch(post({ action: "pilot-speech", text: "جُزْء" }, { headers: { Authorization: `Bearer ${adminToken}` } }), { DB: mockDb(), ADMIN_TOKEN: adminToken, OPENAI_API_KEY: "test-key" });
  assert.equal(response.status, 200);
  assert.equal(called, true);
  const body = await response.json();
  assert.equal(body.audioBase64, "e30=");
});

test("normal answer evaluation remains available without ADMIN_TOKEN", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    output: [{ content: [{ type: "output_text", text: JSON.stringify({ correct: true, correction: "" }) }] }],
  }), { status: 200, headers: { "Content-Type": "application/json" } });

  const response = await worker.fetch(post({
    action: "evaluate", word: "كتاب", acceptedMeanings: ["ספר"], answer: "ספר",
  }), { DB: mockDb() });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { correct: true, correction: "" });
});

test("rate limits answer evaluation without blocking ordinary requests", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response(JSON.stringify({ output: [{ content: [{ type: "output_text", text: '{"correct":true,"correction":""}' }] }] }), { status: 200 });
  };
  const response = await worker.fetch(post({
    action: "evaluate", word: "كتاب", acceptedMeanings: ["ספר"], answer: "ספר",
  }), { DB: mockDb(31) });

  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After") !== null, true);
  assert.equal(called, false);
});

test("applies a stricter rate limit to example generation", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response(JSON.stringify({ output: [{ content: [{ type: "output_text", text: '{"sentence":"...","translation":"...","word_transliteration_hebrew":"..."}' }] }] }), { status: 200 });
  };
  const response = await worker.fetch(post({ action: "generate", word: "كتاب", meaning: "ספר" }), { DB: mockDb(6) });
  assert.equal(response.status, 429);
  assert.equal(called, false);
});

test("rate limits audio even when the administrator token is valid", async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response(new Uint8Array(), { status: 200 }); };
  const response = await worker.fetch(post(
    { action: "pilot-speech", text: "جُزْء" },
    { headers: { Authorization: `Bearer ${adminToken}` } },
  ), { DB: mockDb(11), ADMIN_TOKEN: adminToken, OPENAI_API_KEY: "test-key" });
  assert.equal(response.status, 429);
  assert.equal(called, false);
});

test("does not expose upstream provider errors", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "private account diagnostic" } }), { status: 500 });
  const response = await worker.fetch(post({
    action: "evaluate", word: "كتاب", acceptedMeanings: ["ספר"], answer: "ספר",
  }), { DB: mockDb() });

  assert.equal(response.status, 502);
  const body = await response.text();
  assert.equal(body.includes("private account diagnostic"), false);
  assert.equal(body, '{"error":"Upstream service unavailable"}');
});


test("rejects legacy progress credentials in GET query strings", async () => {
  const userId = "a".repeat(32);
  const request = new Request(`https://worker.example/api?action=progress&user=${userId}`, {
    headers: { Origin: allowedOrigin, "CF-Connecting-IP": "203.0.113.5" },
  });
  const response = await worker.fetch(request, {});
  assert.equal(response.status, 405);
  assert.equal((await response.text()).includes(userId), false);
});

test("reads anonymous progress through a POST JSON body", async () => {
  const response = await worker.fetch(post({ action: "progress-read", userId: "a".repeat(32) }), { DB: mockDb() });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { found: false, state: null });
});

test("validates POST progress-read identity before touching the database", async () => {
  const response = await worker.fetch(post({ action: "progress-read", sessionToken: "short" }), {});
  assert.equal(response.status, 400);
});
