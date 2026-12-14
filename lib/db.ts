import "server-only";
import mysql from "mysql2/promise";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "@/db/schema";
import { mysqlConnectionOptions } from "@/lib/db-options";

type Db = MySql2Database<typeof schema>;

// Reuse one pool per function instance. On Vercel each instance holds at most
// one MySQL connection, so a burst of answers can't exhaust max_connections.
const globalForDb = globalThis as unknown as { pollyPool?: mysql.Pool; pollyDb?: Db };

export function getPool(): mysql.Pool {
  if (!globalForDb.pollyPool) {
    globalForDb.pollyPool = mysql.createPool({
      ...mysqlConnectionOptions(),
      connectionLimit: process.env.VERCEL ? 1 : 5,
      maxIdle: process.env.VERCEL ? 1 : 5,
      idleTimeout: 60_000,
      waitForConnections: true,
      queueLimit: 0,
      enableKeepAlive: true,
    });
    // Make CURRENT_TIMESTAMP and NOW() use UTC on every connection.
    globalForDb.pollyPool.pool.on("connection", (conn) => {
      conn.query("SET time_zone = '+00:00'");
    });
  }
  return globalForDb.pollyPool;
}

export function getDb(): Db {
  if (!globalForDb.pollyDb) {
    globalForDb.pollyDb = drizzle(getPool(), { schema, mode: "default" });
  }
  return globalForDb.pollyDb;
}
