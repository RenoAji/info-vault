import { ChatOpenAI } from "@langchain/openai";

function getLlmConfig() {
  const env = process.env;

  // 9router / OmniRoute gateway takes precedence when configured.
  if (env.NINEROUTER_URL) {
    if (!env.NINEROUTER_MODEL) throw new Error("NINEROUTER_MODEL is not set");
    const url = env.NINEROUTER_URL.replace(/\/+$/, "");
    return {
      baseURL: url.endsWith("/v1") ? url : `${url}/v1`,
      apiKey: env.NINEROUTER_KEY || "not-needed", // key is optional locally
      model: env.NINEROUTER_MODEL,
    };
  }

  if (env.OPENROUTER_API_KEY) {
    return {
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: env.OPENROUTER_API_KEY,
      model: env.OPENROUTER_MODEL || "z-ai/glm-4.5-air:free",
    };
  }

  throw new Error(
    "No AI provider configured. Set NINEROUTER_URL or OPENROUTER_API_KEY."
  );
}

/**
 * Returns a new client on every call. Don't share one between plain and
 * tool-bound use: in @langchain/openai 0.6.x, bindTools() mutates the instance.
 */
export function createLlm(temperature: number) {
  const { baseURL, apiKey, model } = getLlmConfig();
  return new ChatOpenAI({
    model,
    apiKey,
    temperature,
    timeout: 120000,
    configuration: { baseURL },
  });
}
