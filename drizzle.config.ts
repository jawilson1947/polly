import { defineConfig } from "drizzle-kit";

// `npm run db:generate` only reads the schema; no database connection is needed.
export default defineConfig({
  dialect: "mysql",
  schema: "./db/schema.ts",
  out: "./db/migrations",
  strict: true,
  verbose: true,
});
