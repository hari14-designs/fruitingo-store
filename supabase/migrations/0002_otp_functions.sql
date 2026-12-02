-- Atomic OTP verification to prevent race conditions.
-- Returns: 'ok' | 'expired' | 'invalid' | 'max_attempts' | 'not_found'
create or replace function public.verify_otp(
  p_email text,
  p_purpose text,
  p_otp_hash text
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  rec public.otp_verifications%rowtype;
begin
  select * into rec
  from public.otp_verifications
  where email = p_email and purpose = p_purpose and consumed_at is null
  order by created_at desc
  limit 1
  for update; -- row lock prevents concurrent verify races

  if not found then
    return 'not_found';
  end if;

  if now() > rec.expires_at then
    return 'expired';
  end if;

  if rec.attempts >= rec.max_attempts then
    return 'max_attempts';
  end if;

  if rec.otp_hash = p_otp_hash then
    update public.otp_verifications
    set consumed_at = now()
    where id = rec.id;
    return 'ok';
  end if;

  update public.otp_verifications
  set attempts = attempts + 1
  where id = rec.id;

  return 'invalid';
end $$;

-- Atomic resend counter: returns true if resend allowed (max 3 per 10 min)
create or replace function public.otp_resend_allowed(
  p_email text,
  p_purpose text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  rec public.otp_verifications%rowtype;
begin
  select * into rec
  from public.otp_verifications
  where email = p_email and purpose = p_purpose and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if not found then
    return true;
  end if;

  if rec.resend_window_start is null or rec.resend_window_start < now() - interval '10 minutes' then
    update public.otp_verifications
    set resend_count = 1, resend_window_start = now()
    where id = rec.id;
    return true;
  end if;

  if rec.resend_count >= 3 then
    return false;
  end if;

  update public.otp_verifications
  set resend_count = resend_count + 1
  where id = rec.id;
  return true;
end $$;

-- Invalidate any prior unconsumed OTPs for an email+purpose before issuing a new one
create or replace function public.issue_otp(
  p_email text,
  p_purpose text,
  p_otp_hash text,
  p_expires_at timestamptz
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.otp_verifications
  set consumed_at = now()
  where email = p_email and purpose = p_purpose and consumed_at is null;

  insert into public.otp_verifications (email, purpose, otp_hash, expires_at)
  values (p_email, p_purpose, p_otp_hash, p_expires_at);
end $$;
