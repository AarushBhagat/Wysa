import { GoogleGenAI } from "@google/genai";
import {
  FIXED_PROBE_SYSTEM_INSTRUCTION,
  PROBE_RESPONSE_JSON_SCHEMA,
} from "./ai-probe";

export type ProbeGeneratorFn = (prompt: string) => Promise<string>;

export async function generateProbingQuestionsWithGemini(
  prompt: string,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();

  if (!apiKey || !model) {
    throw new Error("Gemini API configuration is missing.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: FIXED_PROBE_SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseJsonSchema: PROBE_RESPONSE_JSON_SCHEMA,
    },
  });

  return response.text ?? "";
}
