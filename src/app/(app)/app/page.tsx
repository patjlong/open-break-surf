import { z } from 'zod';

import { SpotCard } from '@/components/forecast/spot-card';
import { SPOTS } from '@/config/spots';
import { getAllBundles } from '@/lib/forecast/bundle';
import { scoreSpot } from '@/lib/scope/engine';
import { ANON_USER } from '@/lib/scope/types';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const profileSchema = z.object({ home_spot_id: z.string().uuid().nullable() });
const spotSchema = z.object({ slug: z.string() });

async function getHomeSpotSlug(): Promise<string | null> {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!configured) return null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const profileResult = await supabase.from('profiles').select('home_spot_id').eq('id', user.id).maybeSingle();
    const profile = profileSchema.safeParse(profileResult.data);
    if (!profile.success || !profile.data.home_spot_id) return null;
    const spotResult = await supabase.from('spots').select('slug').eq('id', profile.data.home_spot_id).maybeSingle();
    const spot = spotSchema.safeParse(spotResult.data);
    return spot.success && SPOTS.some((item) => item.slug === spot.data.slug) ? spot.data.slug : null;
  } catch {
    return null;
  }
}

export default async function ForecastDashboardPage() {
  const now = new Date();
  const [bundles, homeSpotSlug] = await Promise.all([getAllBundles(), getHomeSpotSlug()]);
  const bundleBySlug = new Map(bundles.map((bundle) => [bundle.spotSlug, bundle]));
  const orderedSpots = [...SPOTS].sort((a, b) => {
    if (a.slug === homeSpotSlug) return -1;
    if (b.slug === homeSpotSlug) return 1;
    return SPOTS.indexOf(a) - SPOTS.indexOf(b);
  });
  const waiting = bundles.every((bundle) => bundle.hourly.length === 0);

  // Manual empty-cache check: with Supabase env unset, this page renders all four
  // configured spots with real engine 0 scores and the waiting state below.
  return (
    <section aria-labelledby='forecast-title'>
      <header className='mb-8 grid gap-5 border-b border-border pb-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-end lg:mb-10'>
        <div className='max-w-3xl'>

          <h1 id='forecast-title' className='text-4xl font-semibold tracking-[-0.05em] text-foreground sm:text-5xl lg:text-6xl'>Know before you go.</h1>
          <p className='mt-4 max-w-2xl text-base leading-7 text-muted-foreground'>Four breaks scored from public marine, weather, tide, buoy, and safety data. Every reading keeps its source attached.</p>
        </div>
        <p className='font-mono text-xs text-muted-foreground'>Updated {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} ET</p>
      </header>

      {waiting ? (
        <div role='status' className='mb-6 border-l-2 border-primary bg-secondary px-4 py-3 text-sm text-muted-foreground'>
          Waiting for first forecast. Scores stay at the engine result until source data arrives.
        </div>
      ) : null}

      <div className='grid gap-5 xl:grid-cols-2'>
        {orderedSpots.map((spot) => {
          const bundle = bundleBySlug.get(spot.slug);
          if (!bundle) return null;
          const scope = scoreSpot(bundle, spot, ANON_USER, now);
          return <SpotCard key={spot.slug} spot={spot} bundle={bundle} scope={scope} now={now} isHome={spot.slug === homeSpotSlug} />;
        })}
      </div>
    </section>
  );
}
