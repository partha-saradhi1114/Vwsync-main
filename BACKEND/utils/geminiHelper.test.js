import test from "node:test";
import assert from "node:assert/strict";
import { getHealthyGeminiKeys, markGeminiKeyFailed } from "./geminiHelper.js";

test("getHealthyGeminiKeys deduplicates keys and temporarily skips failed 403 keys", () => {
  const prev2 = process.env.GEMINI_API_KEY_2;
  const prev3 = process.env.GEMINI_API_KEY_3;
  const prevCopilot = process.env.COPILOT_GEMINI_API_KEY;

  process.env.COPILOT_GEMINI_API_KEY = "dead-key-403";
  process.env.GEMINI_API_KEY_2 = "healthy-key-2";
  process.env.GEMINI_API_KEY_3 = "healthy-key-2"; // duplicate

  try {
    assert.deepEqual(getHealthyGeminiKeys(), ["dead-key-403", "healthy-key-2"]);
    markGeminiKeyFailed("dead-key-403", { status: 403, message: "Permission denied" });
    assert.deepEqual(getHealthyGeminiKeys(), ["healthy-key-2"]);
  } finally {
    process.env.GEMINI_API_KEY_2 = prev2;
    process.env.GEMINI_API_KEY_3 = prev3;
    process.env.COPILOT_GEMINI_API_KEY = prevCopilot;
  }
});
