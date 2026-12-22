# Razorpay subscriptions

NammaDukaan charges **₹299 for 30 days** of billing access. Product management remains available without a subscription, while invoice creation and sales require an active subscription. Renewals are manual; each verified payment extends the current expiry by 30 days.

## Database

Apply `supabase/migrations/202612130016_business_subscription_razorpay.sql` and `supabase/migrations/202612130017_subscription_price_199.sql` after the existing migrations. The second migration retains its historical filename; the current ₹299 price is enforced by the server-side order amount in `api/_lib/subscription.js`. The migrations add subscription payment records, a 30-day activation function, and a database trigger that blocks invoice creation after expiry.

## Vercel configuration

Deploy the Vercel API handlers in `api/subscription` and set these project environment variables:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

Keep the Supabase service-role key and Razorpay secret server-side; never expose them through `VITE_` variables. Use Razorpay test credentials in Preview/Development and live credentials in Production.

## Payment flow

The server creates a fixed-price INR order. Razorpay Standard Checkout collects the payment, and the server verifies its signature and confirms the captured amount before activating the subscription. The Vercel API routes are not served by the Vite development server; test the end-to-end payment flow on a Vercel Preview deployment with Razorpay test mode.
