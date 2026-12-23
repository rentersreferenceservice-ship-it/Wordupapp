-- Lets Word Up remember each subscriber's Stripe customer (billing portal,
-- matching cancellations, and reusing the customer on a new checkout).
-- The webhook has been trying to save this since launch, but the column
-- never existed, so those saves failed silently.
alter table user_usage add column if not exists stripe_customer_id text;
create index if not exists user_usage_stripe_customer on user_usage (stripe_customer_id);
