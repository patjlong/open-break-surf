export interface SessionBoard {
  id: string;
  label: string;
}

export interface SessionSpot {
  slug: string;
  name: string;
}

export const SPOT_TIME_ZONE = "America/New_York";

export function formatSessionDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: SPOT_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return "Not recorded";
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) return `${remaining} min`;
  return remaining === 0 ? `${hours} hr` : `${hours} hr ${remaining} min`;
}
