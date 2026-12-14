/**
 * Applies pending SQL migrations from db/migrations: npm run db:migrate
 */
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { mysqlConnectionOptions } from "../lib/db-options";

async function main() {
  const conn = await mysql.createConnection({ ...mysqlConnectionOptions(), multipleStatements: true });
  try {
    await conn.query("SET time_zone = '+00:00'");
    await migrate(drizzle(conn), { migrationsFolder: "./db/migrations" });
    console.log("Migrations applied.");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  // Drizzle wraps the real MySQL error in err.cause; show that too.
  const cause = err?.cause;
  console.error("Migration failed:", err?.message ?? err);
  if (cause) {
    console.error(`MySQL error: ${cause.code ?? ""} ${cause.errno ?? ""} ${cause.sqlMessage ?? cause.message ?? cause}`.trim());
  }
  process.exit(1);
});
