-- FCM registration tokens are longer than the existing Apple/Expo limit.
-- Preserve the old cap for all other tokens and keep the token table private.
alter table public.mobile_push_devices
  drop constraint mobile_push_devices_token_check,
  add constraint mobile_push_devices_token_check check (
    length(token) <= 160
    or (platform = 'android' and token like 'fcm:%' and length(token) <= 504)
  );
