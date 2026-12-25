import test from "node:test"; import assert from "node:assert/strict";
import { respell, candidates, isModelProblem } from "../../site/js/model-handoff.js";
test("known spelling swap only on openrouter", () => {
  assert.equal(respell("alibaba/qwen3.8-flash", "https://openrouter.ai/api/v1"), "qwen/qwen3.8-flash");
  assert.equal(respell("alibaba/qwen3.8-flash", "https://api.otari.ai/v1"), "alibaba/qwen3.8-flash");
});
test("same tail first, else fast; never :free", () => {
  assert.equal(candidates("alibaba/qwen3.8-flash", ["x/big", "qwen/qwen3.8-flash"])[0], "qwen/qwen3.8-flash");
  assert.equal(candidates("alibaba/qwen3.8-flash", ["a/huge", "openai/gpt-4.1-mini", "z/glm:free"])[0], "openai/gpt-4.1-mini");
  assert.equal(candidates("m", ["a/huge"]).length, 0);
});
test("model-problem detector", () => {
  assert.ok(isModelProblem(400, '{"error":{"message":"alibaba/qwen3.8-flash is not a valid model ID"}}'));
  assert.ok(isModelProblem(404, "This model models/gemini-2.5-flash is no longer available to new users."));
  assert.ok(isModelProblem(503, "high demand"));
  assert.ok(!isModelProblem(402, "Insufficient credits"));
  assert.ok(!isModelProblem(400, "messages must not be empty"));
});
test("real Google list (Dec 25 2026): skips image/tts/preview, newest first", () => {
  const ids = ["models/gemini-2.5-flash-preview-tts","models/gemini-flash-latest","models/gemini-2.5-flash","models/gemini-2.5-flash-lite","models/gemini-2.5-flash-image","models/gemini-3-flash-preview","models/gemini-3.1-flash-lite","models/gemini-3.8-flash","models/gemini-3.7-flash"];
  assert.deepEqual(candidates("alibaba/qwen3.8-flash", ids).slice(0, 4), ["models/gemini-3.8-flash","models/gemini-3.7-flash","models/gemini-2.5-flash","models/gemini-3.1-flash-lite"]);
});
test("runtime/llm.js is the pinned copy (no hand-off code inside)", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../../site/runtime/llm.js", import.meta.url), "utf8");
  assert.ok(!/modelForRouter|substituteCandidates/.test(src));
});
