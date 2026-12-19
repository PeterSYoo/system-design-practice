import { useEffect, useState } from "react";
import { CLAUDE_MODELS, EFFORT_LEVELS, MODELS_WITHOUT_EFFORT, type ClaudeSettings, type EffortLevel } from "@sdp/shared";
import { api } from "@/api";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useApp } from "@/state";

const EFFORT_LABELS: Record<EffortLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra high",
  max: "Max",
};

// Radix Select can't use "" as an item value, so "no choice saved" goes by this name in the lists
const DEFAULT = "default";

/** A dropdown with a glass list; `fill` makes it the larger size and lets it grow. */
function Picker({
  fill,
  label,
  title,
  value,
  disabled,
  options,
  onChange,
}: {
  fill?: boolean;
  label: string;
  title: string;
  value: string;
  disabled?: boolean;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value || DEFAULT} disabled={disabled} onValueChange={(v) => onChange(v === DEFAULT ? "" : v)}>
      <SelectTrigger aria-label={label} title={title} size={fill ? "default" : "sm"} className={fill ? "min-w-0 flex-1" : "w-auto"}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.id || DEFAULT} value={o.id || DEFAULT}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Model and effort dropdowns. The choice is saved on the server and applies to every Claude call.
 * `fill` stretches both dropdowns across the available width.
 */
export default function ModelPicker({ fill, className }: { fill?: boolean; className?: string }) {
  const busy = useApp((s) => s.streaming !== null);
  const [settings, setSettings] = useState<ClaudeSettings | null>(null);

  useEffect(() => {
    api.getSettings().then(setSettings, () => setSettings({}));
  }, []);

  const update = (next: ClaudeSettings) => {
    const prev = settings;
    setSettings(next);
    api.saveSettings(next).then(setSettings, () => setSettings(prev));
  };

  if (!settings) return null;
  const model = settings.model ?? "";
  const noEffort = MODELS_WITHOUT_EFFORT.includes(model);
  // Show a model saved in settings.json by hand even when the list doesn't include it.
  const models = CLAUDE_MODELS.some((m) => m.id === model) ? CLAUDE_MODELS : [...CLAUDE_MODELS, { id: model, label: model }];

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Picker
        fill={fill}
        label="Claude model"
        title="Claude model"
        value={model}
        disabled={busy}
        options={models}
        onChange={(v) => update({ ...settings, model: v || undefined })}
      />
      <Picker
        fill={fill}
        label="Effort level"
        title={noEffort ? "This model has no effort setting" : "Effort level"}
        value={noEffort ? "" : (settings.effort ?? "")}
        disabled={busy || noEffort}
        options={[{ id: "", label: "Default effort" }, ...EFFORT_LEVELS.map((level) => ({ id: level, label: EFFORT_LABELS[level] }))]}
        onChange={(v) => update({ ...settings, effort: (v || undefined) as EffortLevel | undefined })}
      />
    </div>
  );
}

/** A card with a title and blurb on the left and full-width dropdowns on the right, for the start screens. */
export function ModelCard({ description }: { description: string }) {
  return (
    <section className="dl-glass dl-glass--rect sdp-clear-glass [--dl-glass-large-density:0] [--dl-glass-radius:var(--dl-radius-lg)] flex flex-wrap items-center justify-between gap-x-8 gap-y-3 p-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">Claude model</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <ModelPicker fill className="min-w-60 flex-1" />
    </section>
  );
}
