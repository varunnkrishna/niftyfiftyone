import { z } from 'zod';

const intradayPoint = z.object({ t: z.string(), p: z.number() });

const niftySchema = z.object({
  close: z.number(),
  changePct: z.number(),
  changePts: z.number(),
  prevClose: z.number(),
  open: z.number(),
  dayHigh: z.number(),
  dayHighTime: z.string(),
  dayLow: z.number(),
  closeTime: z.string(),
  intraday: z.array(intradayPoint).min(12),
});

const feverSchema = z.object({
  vix: z.number(),
  vixChangePct: z.number(),
  level: z.enum(['Calm', 'Warm', 'Hot', 'Feverish']),
  trend: z.enum(['rising', 'falling', 'flat']),
  note: z.string(),
});

const flowsSchema = z.object({
  fii: z.number(),
  dii: z.number(),
  net: z.number(),
  line: z.string(),
  extra: z.string().nullable().optional(),
});

const usMarketSchema = z.object({
  dow: z.number(),
  nasdaq: z.number(),
  sp500: z.number(),
  line: z.string(),
});

const newsItemSchema = z.object({
  title: z.string(),
  source: z.string(),
  url: z.string().url(),
  impact: z.enum(['down', 'watch', 'up']),
  tag: z.string().nullable().optional(),
});

const yourTakeSchema = z.object({
  body: z.string(),
  takeaway: z.string(),
  explainer: z.string().nullable().optional(),
});

const closedInfoSchema = z.object({
  reason: z.string(),
  lastCloseDate: z.string(),
  lastClose: z.number(),
  lastCloseChangePct: z.number(),
  resumesText: z.string(),
});

const communitySchema = z.object({
  enabled: z.boolean().default(false),
});

export const daySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marketOpen: z.boolean(),
  nifty: niftySchema.nullable().optional(),
  oneLiner: z.string().nullable().optional(),
  fever: feverSchema.nullable().optional(),
  flows: flowsSchema.nullable().optional(),
  usMarket: usMarketSchema.nullable().optional(),
  news: z.array(newsItemSchema).default([]),
  yourTake: yourTakeSchema.nullable().optional(),
  deskNote: z.string().nullable().optional(),
  closedInfo: closedInfoSchema.nullable().optional(),
  community: communitySchema.default({ enabled: false }),
});

export type Day = z.infer<typeof daySchema>;
