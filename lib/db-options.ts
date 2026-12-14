import type { ConnectionOptions } from "mysql2";
import { serverEnv } from "@/lib/env";

/** Connection settings shared by the app pool and the CLI scripts. */
export function mysqlConnectionOptions(): ConnectionOptions {
  const env = serverEnv();
  let ssl: ConnectionOptions["ssl"];
  if (env.MYSQL_SSL !== "off") {
    ssl = {
      minVersion: "TLSv1.2",
      rejectUnauthorized: env.MYSQL_SSL === "required",
      ...(env.MYSQL_SSL_CA ? { ca: env.MYSQL_SSL_CA.replace(/\\n/g, "\n") } : {}),
    };
  }
  return {
    host: env.MYSQL_HOST,
    port: env.MYSQL_PORT,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD,
    database: env.MYSQL_DATABASE,
    ssl,
    timezone: "Z", // store and read all DATETIMEs as UTC
    dateStrings: false,
    connectTimeout: 10_000,
    charset: "utf8mb4_unicode_ci",
  };
}
