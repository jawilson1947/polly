/**
 * Verifies the MySQL connection from your machine: npm run db:check
 * Prints the server version, whether TLS is in use, and max_connections.
 */
import mysql from "mysql2/promise";
import { mysqlConnectionOptions } from "../lib/db-options";

async function main() {
  const opts = mysqlConnectionOptions();
  console.log(`Connecting to ${opts.host}:${opts.port} as ${opts.user} (TLS: ${process.env.MYSQL_SSL ?? "required"}) ...`);
  const conn = await mysql.createConnection(opts);
  try {
    await conn.query("SET time_zone = '+00:00'");
    const [[ver]] = (await conn.query("SELECT VERSION() AS version, CURRENT_USER() AS user")) as any;
    const [[cipher]] = (await conn.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'")) as any;
    const [[maxConn]] = (await conn.query("SHOW VARIABLES LIKE 'max_connections'")) as any;
    const [[tz]] = (await conn.query("SELECT @@session.time_zone AS tz")) as any;
    console.log(`  MySQL version:    ${ver.version}`);
    console.log(`  Connected as:     ${ver.user}`);
    console.log(`  TLS cipher:       ${cipher?.Value || "(none — connection is NOT encrypted)"}`);
    console.log(`  max_connections:  ${maxConn?.Value}`);
    console.log(`  Session timezone: ${tz.tz}`);
    const major = Number(String(ver.version).split(".")[0]);
    if (major < 8 && !String(ver.version).toLowerCase().includes("mariadb")) {
      console.warn("  Warning: MySQL 8.0+ is recommended.");
    }
    if (Number(maxConn?.Value) < 200) {
      console.warn("  Warning: max_connections is below 200; raise it on the server before launch.");
    }
    console.log("OK");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Database check failed:", err.message ?? err);
  process.exit(1);
});
