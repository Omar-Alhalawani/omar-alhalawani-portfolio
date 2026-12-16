import { GoogleGenAI } from '@google/genai';
import type { Turn } from './protocol.ts';
export type Generate = (params: {
  key: string;
  model: string;
  turns: Turn[];
  system: string;
  signal: AbortSignal;
}) => AsyncIterable<string>;

export const generate: Generate = async function* ({ key, model, turns, system, signal }) {
  const ai = new GoogleGenAI({
    apiKey: key,
    vertexai: false,
    httpOptions: { retryOptions: { attempts: 1 } },
  });
  const stream = await ai.models.generateContentStream({
    model,
    contents: turns.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.text }] })),
    config: { systemInstruction: system, temperature: 0.35, maxOutputTokens: 320, abortSignal: signal },
  });
  for await (const chunk of stream) {
    const candidate = chunk.candidates?.[0];
    if (
      chunk.promptFeedback?.blockReason ||
      ['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'IMAGE_SAFETY'].includes(
        candidate?.finishReason ?? '',
      )
    )
      throw Error('refusal');
    for (const part of candidate?.content?.parts ?? []) {
      if (!part.thought && typeof part.text === 'string') yield part.text;
    }
    if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw Error('unknown');
  }
};
