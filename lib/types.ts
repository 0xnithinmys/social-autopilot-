import type { Kind } from "./pricing";

export type Platform = "linkedin" | "instagram" | "threads" | "x";
export const PLATFORMS: Platform[] = ["linkedin", "instagram", "threads", "x"];

export type Source = { title: string; url: string };

export type Topic = {
  title: string;
  angle: string;
  whyNow: string;
  sources: Source[];
};

export type PostStatus = "draft" | "scheduled" | "publishing" | "published" | "failed" | "skipped";

export type PostRow = {
  id: string;
  day: string;
  /** 0, 1, 2: the first, second or third planned post of the day */
  slot: number;
  /** 0 for planned posts, 1, 2, ... for posts made by hand that day */
  extra: number;
  kind: Kind;
  poll: { question: string; options: string[] } | null;
  /** Pages of a carousel or document, the cover first */
  slide_ids: string[];
  /** The customer's own PDF, when they posted one */
  pdf_id: string | null;
  platform: Platform;
  status: PostStatus;
  service: string;
  format: string;
  topic: Topic & { slotReason?: string };
  body: string;
  image_id: string | null;
  image_alt: string | null;
  scheduled_at: Date;
  slot_hour: number;
  published_at: Date | null;
  external_id: string | null;
  external_url: string | null;
  attempts: number;
  last_error: string | null;
  metrics: Record<string, number> | null;
  metrics_at: Date | null;
  created_at: Date;
  agent_trace: AgentTrace | null;
};

export type AgentTrace = {
  events: { agent: string; kind: string; text: string; at: string }[];
  candidates?: { title: string; buzz: number; service: string }[];
  editor?: { angle: string; why: string };
  design?: { layout: string; description?: string; reason: string; credits?: string[]; colors?: string[]; frame?: string; system?: string; look?: string; picture?: string; photo?: string; /** Chosen by the customer for this post */ photos?: string[]; plain?: boolean; /** Pages of the customer's own PDF */ pages?: number };
  /** Everything needed to redraw the image in another layout. */
  studio?: { card: import("./studio/layouts").Card; picture: string; photoSearches: string[]; look: string; pictureId: string | null; slides: import("./studio/slides").Slide[]; closing: import("./studio/slides").Slide | null };
  /** What this post cost to make, in rupees before GST. */
  cost?: { totalInr: number; lines: { step: string; model: string; input: number; cached: number; output: number; inr: number }[] };
};
