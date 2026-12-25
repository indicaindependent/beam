import test from "node:test"; import assert from "node:assert/strict";
import { modelForRouter, pickSubstitute, isUnknownModelReply } from "../../site/runtime/llm.js";
test("known spelling swap only on openrouter", () => {
  assert.equal(modelForRouter("alibaba/qwen3.8-flash", "https://openrouter.ai/api/v1"), "qwen/qwen3.8-flash");
  assert.equal(modelForRouter("alibaba/qwen3.8-flash", "https://api.otari.ai/v1"), "alibaba/qwen3.8-flash");
});
test("pick same tail, else fast; never :free", () => {
  assert.equal(pickSubstitute("alibaba/qwen3.8-flash", ["x/big", "qwen/qwen3.8-flash"]), "qwen/qwen3.8-flash");
  assert.equal(pickSubstitute("alibaba/qwen3.8-flash", ["a/huge", "openai/gpt-4.1-mini", "z/glm:free"]), "openai/gpt-4.1-mini");
  assert.equal(pickSubstitute("m", ["a/huge"]), "");
});
test("unknown-model detector", () => {
  assert.ok(isUnknownModelReply(400, '{"error":{"message":"alibaba/qwen3.8-flash is not a valid model ID"}}'));
  assert.ok(!isUnknownModelReply(402, "exceed your available credits"));
  assert.ok(!isUnknownModelReply(400, "messages must not be empty"));
});
import { substituteCandidates } from "../../site/runtime/llm.js";
test("newest flash first, skip tried + preview", () => {
  const ids = ["models/gemini-2.5-flash", "models/gemini-3.8-flash", "models/gemini-3.9-flash-preview", "models/gemini-3.0-flash"];
  assert.deepEqual(substituteCandidates("alibaba/qwen3.8-flash", ids).slice(0, 3), ["models/gemini-3.8-flash", "models/gemini-3.0-flash", "models/gemini-2.5-flash"]);
  assert.equal(substituteCandidates("x", ids, ["models/gemini-3.8-flash"])[0], "models/gemini-3.0-flash");
});
test("real Google list (Dec 25 2026): skips image/tts, picks a text flash", () => {
  const ids = ['models/gemini-2.5-flash-preview-tts','models/gemini-flash-latest','models/gemini-flash-lite-latest','models/gemini-2.5-flash','models/gemini-2.5-flash-lite','models/gemini-2.5-flash-image','models/gemini-3-flash-preview','models/gemini-3.1-flash-lite','models/gemini-3.1-flash-image'];
  assert.deepEqual(substituteCandidates("alibaba/qwen3.8-flash", ids).slice(0, 3), ["models/gemini-2.5-flash", "models/gemini-3.1-flash-lite", "models/gemini-2.5-flash-lite"]);
});
