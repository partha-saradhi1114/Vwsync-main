import { GoogleGenerativeAI } from "@google/generative-ai";

const failedKeyCooldown = new Map();
const KEY_COOLDOWN_MS = 10 * 60 * 1000;

export const markGeminiKeyFailed = (apiKey, err) => {
  if (!apiKey) return;
  const msg = String(err?.message || err || "").toLowerCase();
  const status = err?.status || err?.response?.status;
  if (
    status === 401 ||
    status === 403 ||
    msg.includes("403") ||
    msg.includes("401") ||
    msg.includes("permission denied") ||
    msg.includes("api key not valid") ||
    msg.includes("api_key_invalid")
  ) {
    failedKeyCooldown.set(apiKey, Date.now() + KEY_COOLDOWN_MS);
  }
};

export const getHealthyGeminiKeys = (preferredKeys = []) => {
  const rawList = [
    ...preferredKeys,
    process.env.COPILOT_GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_4,
  ];

  const unique = [];
  for (const key of rawList) {
    if (typeof key !== "string") continue;
    const trimmed = key.trim();
    if (!trimmed || unique.includes(trimmed)) continue;
    unique.push(trimmed);
  }

  const now = Date.now();
  const active = unique.filter((k) => {
    const until = failedKeyCooldown.get(k);
    if (!until) return true;
    if (now > until) {
      failedKeyCooldown.delete(k);
      return true;
    }
    return false;
  });

  return active.length > 0 ? active : unique;
};

export const generateGeminiContentWithFallback = async ({
  prompt,
  preferredKeys = [],
  candidateModels = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"],
  generationConfig,
}) => {
  const keys = getHealthyGeminiKeys(preferredKeys);
  let lastError = null;

  for (const apiKey of keys) {
    const genAI = new GoogleGenerativeAI(apiKey);
    for (const modelName of candidateModels) {
      if (!modelName) continue;
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          ...(generationConfig ? { generationConfig } : {}),
        });
        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (err) {
        lastError = err;
        markGeminiKeyFailed(apiKey, err);
        const status = err?.status || err?.response?.status;
        if (status === 401 || status === 403) break;
      }
    }
  }

  throw lastError || new Error("No Gemini API keys available");
};
