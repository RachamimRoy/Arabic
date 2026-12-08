import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("browser scripts parse after security UI changes", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.doesNotThrow(() => new Function(app));
  for (const file of ["audio-batch.html", "audio-test.html"]) {
    const html = await readFile(new URL("../" + file, import.meta.url), "utf8");
    const inlineScripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)]
      .map(match => match[1]).filter(source => source.trim());
    assert.ok(inlineScripts.length, "expected inline script in " + file);
    for (const source of inlineScripts) assert.doesNotThrow(() => new Function(source), file);
  }
});


test("app sends progress lookup credentials in a POST body", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /api\(\{action:'progress-read'/);
  assert.doesNotMatch(app, /\?action=progress&/);
});
