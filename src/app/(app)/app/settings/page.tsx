import { z } from "zod";

import { SettingsForm, type SettingsValues } from "@/components/app/settings-form";
import { SPOTS } from "@/config/spots";
import { DEFAULT_WEIGHTS } from "@/lib/scope/types";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const profileSchema = z.object({ display_name: z.string().nullable(), skill_level: z.enum(["beginner", "intermediate", "advanced"]), home_spot_id: z.string().uuid().nullable() });
const userSettingsSchema = z.object({
  scope_weights: z.object({ swell: z.number(), wind: z.number(), tide: z.number() }),
  units: z.enum(["imperial", "metric"]),
  quiet_start: z.number().int().nullable(),
  quiet_end: z.number().int().nullable(),
  email_digest: z.boolean(),
  digest_hour: z.number().int(),
});
const spotSchema = z.object({ slug: z.string() });

const defaults: SettingsValues = {
  displayName: "",
  skillLevel: "intermediate",
  homeSpotSlug: SPOTS[0]?.slug ?? "",
  scopeWeights: DEFAULT_WEIGHTS,
  units: "imperial",
  emailDigest: false,
  digestHour: 6,
};

export default async function SettingsPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  let initialValues = defaults;
  let loadError: string | undefined;
  if (configured) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const [profileResult, settingsResult] = await Promise.all([
        supabase.from("profiles").select("display_name, skill_level, home_spot_id").eq("id", user.id).maybeSingle(),
        supabase.from("user_settings").select("scope_weights, units, quiet_start, quiet_end, email_digest, digest_hour").eq("user_id", user.id).maybeSingle(),
      ]);
      const profile = profileSchema.safeParse(profileResult.data);
      const settings = userSettingsSchema.safeParse(settingsResult.data);
      let homeSpotSlug = defaults.homeSpotSlug;
      if (profile.success && profile.data.home_spot_id) {
        const spotResult = await supabase.from("spots").select("slug").eq("id", profile.data.home_spot_id).maybeSingle();
        const spot = spotSchema.safeParse(spotResult.data);
        if (spot.success) homeSpotSlug = spot.data.slug;
      }
      initialValues = {
        displayName: profile.success ? profile.data.display_name ?? "" : defaults.displayName,
        skillLevel: profile.success ? profile.data.skill_level : defaults.skillLevel,
        homeSpotSlug,
        scopeWeights: settings.success ? settings.data.scope_weights : defaults.scopeWeights,
        units: settings.success ? settings.data.units : defaults.units,
        quietStart: settings.success ? settings.data.quiet_start ?? undefined : undefined,
        quietEnd: settings.success ? settings.data.quiet_end ?? undefined : undefined,
        emailDigest: settings.success ? settings.data.email_digest : defaults.emailDigest,
        digestHour: settings.success ? settings.data.digest_hour : defaults.digestHour,
      };
      if (profileResult.error || settingsResult.error) loadError = "Some saved settings could not be loaded. Defaults are shown where needed.";
    }
  }

  return (
    <section className="mx-auto max-w-4xl" aria-labelledby="settings-title">
      <header className="mb-8 max-w-2xl"><h1 id="settings-title" className="text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">Settings</h1><p className="mt-3 text-base leading-7 text-muted-foreground">Tune recommendations without hiding what the forecast says.</p></header>
      {loadError ? <div role="alert" className="mb-6 rounded-lg border border-border bg-secondary px-4 py-3 text-sm text-foreground">{loadError}</div> : null}
      <SettingsForm initialValues={initialValues} configurationNotice={!configured} />
    </section>
  );
}
