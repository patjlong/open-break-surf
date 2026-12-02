# Operations runbook

Run all SQL in the Supabase SQL Editor with an administrator account. Keep service-role credentials and cron secrets out of tickets, screenshots, and logs.

## Activate a webcam

A webcam must remain inactive while permission is pending. The allowed flow is `pending` to either `official-embed` or `written-permission`, then `is_active = true`. A denied camera stays inactive.

1. Save the provider response or official embed terms outside the database.
2. Confirm the embed URL, source page, and attribution line match that permission.
3. Update the permission state and activate the camera in one statement:

```sql
update public.webcams
set permission_status = 'written-permission',
    is_active = true,
    notes = 'Permission confirmed YYYY-MM-DD. Evidence stored in the ops archive.'
where id = '<webcam-uuid>'
  and permission_status = 'pending';
```

Use `official-embed` instead of `written-permission` only when the provider publishes an official embed. Verify the row before leaving the editor:

```sql
select id, name, provider, permission_status, is_active, attribution, source_page_url
from public.webcams
where id = '<webcam-uuid>';
```

To suspend a feed immediately:

```sql
update public.webcams
set is_active = false
where id = '<webcam-uuid>';
```

## Approve a partner

Confirm the contact, site, promo details, and TV setup with Pat before activation. Then run:

```sql
update public.partners
set status = 'active',
    tv_enabled = true
where id = '<partner-uuid>'
  and status = 'pending';
```

Use `status = 'paused'` and `tv_enabled = false` to stop a placement without deleting its record.

## Configure pg_cron

Set the deployed origin without a trailing slash and use the same secret stored in the hosting environment as `CRON_SECRET`:

```sql
insert into public.app_config (key, value)
values
  ('site_url', 'https://<production-host>'),
  ('cron_secret', '<long-random-secret>')
on conflict (key) do update
set value = excluded.value,
    updated_at = now();
```

Confirm the values exist without copying the secret into a report:

```sql
select key, updated_at
from public.app_config
where key in ('site_url', 'cron_secret');
```

## Rotate CRON_SECRET

1. Generate a new high-entropy secret locally.
2. Update `CRON_SECRET` in every production and preview environment that invokes protected jobs.
3. Update the database value:

```sql
insert into public.app_config (key, value)
values ('cron_secret', '<new-long-random-secret>')
on conflict (key) do update
set value = excluded.value,
    updated_at = now();
```

4. Redeploy the app so the new environment value is active.
5. Invoke `/api/ingest/tick` once with `Authorization: Bearer <new-secret>` and confirm a successful response and a new `ingest_runs` row.
6. Confirm the old secret receives `401 Unauthorized`.

## Monthly checks

- Review Supabase database size, storage, egress, auth monthly active users, and function usage against plan limits.
- Review `ingest_runs` for repeated failures or long-running claims.
- Sum `transcription_ledger.seconds` for the month and reconcile it with transcription provider usage and invoices.
- Review Stripe donations and subscription totals against Stripe reporting when billing is enabled.
- Record any paid API, hosting, storage, email, and transcription charges in the private cost ledger. Investigate unexplained month-over-month changes.
- Recheck every active webcam permission record, source URL, attribution, and playback.
- Recheck active partners and pause outdated TV placements.
