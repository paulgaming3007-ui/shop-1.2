// Hand-written until `npm run cf-typegen` is run. Keep in sync with .env.example.
interface CloudflareEnv {
  ASSETS: Fetcher;
  NEXT_PUBLIC_SITE_URL: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  ACCESS_CODE_PEPPER: string;
  SESSION_SECRET: string;
  PAYPAL_ENV: "sandbox" | "live";
  PAYPAL_CLIENT_ID: string;
  PAYPAL_CLIENT_SECRET: string;
  PAYPAL_WEBHOOK_ID: string;
}
