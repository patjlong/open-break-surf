-- Seed: 4 Virginia Beach spots + webcam candidates (all inactive pending permission).
-- Coordinates are approximate beach positions; spot tuning values (swell window,
-- ideal tide) are starting points to be validated against local sessions.

insert into public.spots
  (slug, name, lat, lon, facing_deg, swell_window_min_deg, swell_window_max_deg,
   ideal_tide_min_ft, ideal_tide_max_ft, bottom, sort_order)
values
  ('first-street-jetty', '1st Street Jetty', 36.8290, -75.9663, 100, 30, 170, 0.5, 3.0, 'sand', 1),
  ('croatan-jetty', 'Croatan Jetty', 36.8258, -75.9667, 100, 30, 170, 0.5, 3.0, 'sand', 2),
  ('croatan-beach', 'Croatan Beach', 36.8180, -75.9650, 100, 30, 170, 1.0, 3.5, 'sand', 3),
  ('sandbridge', 'Sandbridge', 36.7270, -75.9250, 95, 30, 170, 1.0, 3.5, 'sand', 4);

-- Webcam candidates: NOTHING here activates until permission is confirmed and an
-- admin flips is_active. attribution renders on every TV slide that shows the cam.
insert into public.webcams
  (spot_id, name, provider, embed_type, embed_url, source_page_url, attribution, permission_status, is_active, sort_order, notes)
values
  (
    (select id from public.spots where slug = 'first-street-jetty'),
    'SurfChex Virginia Beach', 'surfchex', 'link', null,
    'https://www.surfchex.com/cams/virginia-beach-web-cam/',
    'Camera: SurfChex (surfchex.com)', 'pending', false, 1,
    'Email SurfChex for embed permission before activating. Link-out is allowed meanwhile.'
  ),
  (
    (select id from public.spots where slug = 'first-street-jetty'),
    'VB Oceanfront hotel cam (candidate)', 'hotel', 'link', null,
    'https://vbbound.com/webcams/category/virginia-beach-webcams/',
    'Camera: via VBBound directory', 'pending', false, 2,
    'Identify best hotel stream + owner contact via directory; needs written permission.'
  );
