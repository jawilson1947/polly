import { z } from "zod";

/**
 * Server-side environment, validated lazily so `next build` works without secrets.
 * Call `serverEnv()` inside request handlers or scripts, never at module top level.
 */
const schema = z.object({
  MYSQL_HOST: z.string().min(1, "MYSQL_HOST is required"),
  MYSQL_PORT: z.coerce.number().int().positive().default(3306),
  MYSQL_USER: z.string().min(1, "MYSQL_USER is required"),
  MYSQL_PASSWORD: z.string().min(1, "MYSQL_PASSWORD is required"),
  MYSQL_DATABASE: z.string().min(1).default("polly"),
  MYSQL_SSL: z.enum(["required", "required-no-verify", "off"]).default("required"),
  MYSQL_SSL_CA: z.string().optional(),
  ABLY_API_KEY: z.string().optional(),
  APP_URL: z.string().url().default("https://polly.oucsda.org"),
  SENDGRID_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Polly <noreply@oucsda.org>"),
  APP_SECRET: z.string().min(32, "APP_SECRET must be at least 32 characters").optional(),
  /** Optional "Sign in with Google". Both must be set for the button to appear. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Billing is off unless this is exactly "true". */
  BILLING_ENABLED: z.string().optional(),
  /** Clover Hosted Checkout. Sandbox unless CLOVER_ENV is "production". */
  CLOVER_ENV: z.string().optional(),
  CLOVER_MERCHANT_ID: z.string().optional(),
  CLOVER_PRIVATE_KEY: z.string().optional(),
  CLOVER_WEBHOOK_SECRET: z.string().optional(),
  /** Tests only: a stand-in for Clover's API. */
  CLOVER_API_URL: z.string().optional(),
  /** Vercel sends this with the daily billing job. */
  CRON_SECRET: z.string().optional(),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${problems}`);
  }
  cached = parsed.data;
  return cached;
}
