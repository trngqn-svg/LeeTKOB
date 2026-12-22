import type { Tone } from "../lib/format.ts";
import type { ReviewItem, Verdict } from "../lib/types.ts";

export const VERDICTS: Record<
  Verdict["verdict"],
  { tone: Tone; label: string }
> = {
  pass: { tone: "ok", label: "Đạt" },
  violation: { tone: "bad", label: "Vi phạm" },
  unsure: { tone: "warn", label: "Không chắc" },
};

export const REASONS: Record<
  ReviewItem["reason"],
  { tone: Tone; label: string }
> = {
  violation: { tone: "bad", label: "Vi phạm" },
  unsure: { tone: "warn", label: "Không chắc" },
  sample: { tone: "ok", label: "Mẫu pass 10%" },
};

export const DECIDERS: Record<Verdict["decidedBy"], string> = {
  hard_rule: "Luật cứng",
  model: "Model",
  fallback: "Không máy nào quyết được",
};
