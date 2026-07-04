import { readFileSync } from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { AssembledDay } from './assemble';

const SYSTEM_PROMPT = readFileSync(path.join(import.meta.dirname, 'prompts', 'your-take.md'), 'utf-8');

const draftSchema = z.object({
  oneLiner: z.string(),
  body: z.string(),
  takeaway: z.string(),
  explainer: z.string().nullable(),
});

export type Draft = z.infer<typeof draftSchema>;

function buildUserPrompt(day: AssembledDay, extraInstruction?: string): string {
  const facts = {
    nifty: day.nifty,
    fever: day.fever ? { vix: day.fever.vix, level: day.fever.level, trend: day.fever.trend } : null,
    flows: day.flows ? { fii: day.flows.fii, dii: day.flows.dii, net: day.flows.net } : null,
    usMarket: day.usMarket ? { dow: day.usMarket.dow, nasdaq: day.usMarket.nasdaq, sp500: day.usMarket.sp500 } : null,
    headlines: day.news.map((n) => n.title),
  };
  let prompt = `Today's data:\n${JSON.stringify(facts, null, 2)}`;
  if (extraInstruction) {
    prompt += `\n\nYour previous draft violated the content rules. ${extraInstruction} Regenerate from scratch, following every rule strictly.`;
  }
  return prompt;
}

/** Calls Claude for the two AI-generated fields. Pass `extraInstruction` on the
 * safety-gate's one allowed regeneration attempt after a language-lint failure. */
export async function draftYourTake(day: AssembledDay, extraInstruction?: string): Promise<Draft> {
  const client = new Anthropic();
  const response = await client.messages.parse({
    model: 'claude-opus-4-8',
    max_tokens: 2048,
    thinking: { type: 'adaptive' },
    output_config: {
      effort: 'medium',
      format: zodOutputFormat(draftSchema),
    },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserPrompt(day, extraInstruction) }],
  });

  if (!response.parsed_output) {
    throw new Error('AI draft step: response did not parse against the expected schema');
  }
  return response.parsed_output;
}
