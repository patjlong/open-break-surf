"use client";

import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

interface RatingControlProps {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
  lowLabel: string;
  highLabel: string;
}

export function RatingControl({ label, value, onChange, lowLabel, highLabel }: RatingControlProps) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-foreground">{label}</legend>
      <div className="flex gap-2" role="group" aria-label={`${label}, 1 to 5`}>
        {[1, 2, 3, 4, 5].map((rating) => (
          <button
            key={rating}
            type="button"
            onClick={() => onChange(value === rating ? undefined : rating)}
            aria-label={`${rating} out of 5`}
            aria-pressed={value === rating}
            className={cn(
              "flex size-11 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground outline-none transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring",
              value === rating && "border-primary bg-secondary text-primary",
            )}
          >
            <Star aria-hidden="true" className={cn("size-5", value === rating && "fill-current")} />
          </button>
        ))}
      </div>
      <div className="flex max-w-[15rem] justify-between text-xs text-muted-foreground"><span>{lowLabel}</span><span>{highLabel}</span></div>
    </fieldset>
  );
}
