/**
 * Creates (or resets the password of) the platform owner account.
 *   npm run create-admin                 → ouc-it@oucsda.org
 *   npm run create-admin -- you@example.org
 * The password is typed at the prompt and never stored in a file.
 */
import readline from "node:readline";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { eq } from "drizzle-orm";
import { users, userSessions } from "../db/schema";
import { mysqlConnectionOptions } from "../lib/db-options";
import { hashPassword, passwordProblem } from "../lib/auth/password";
import { normalizeEmail } from "../lib/auth/crypto";

// One readline interface for all prompts. Readline draws each prompt itself (writing the
// prompt separately gets erased when readline redraws the line). While a password is typed,
// keystrokes aren't echoed.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
let muted = false;
const rlOut = rl as unknown as { _writeToOutput: (s: string) => void };
const writeOriginal = rlOut._writeToOutput.bind(rl);
rlOut._writeToOutput = (s: string) => {
  if (!muted) writeOriginal(s);
};

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      if (muted) {
        muted = false;
        process.stdout.write("\n");
      }
      resolve(answer);
    });
    // The prompt has been drawn by now; hide what's typed after it.
    muted = hidden;
  });
}

async function main() {
  const email = normalizeEmail(process.argv[2] ?? "ouc-it@oucsda.org");
  console.log(`Platform admin account: ${email}`);
  const name = (await ask("Name (Enter to keep or skip): ")).trim();
  let password = "";
  for (;;) {
    password = await ask("Password (12+ characters, typing is hidden): ", true);
    const confirm = await ask("Confirm password (hidden): ", true);
    const problem = passwordProblem(password, confirm);
    if (!problem) break;
    console.log(`  ${problem} Try again.`);
  }

  const resetTwoStep = /^y(es)?$/i.test(
    (await ask("Also turn off two-step sign-in (only if you lost your authenticator)? (y/N): ")).trim(),
  );
  rl.close();
  const conn = await mysql.createConnection(mysqlConnectionOptions());
  try {
    await conn.query("SET time_zone = '+00:00'");
    const db = drizzle(conn);
    const passwordHash = await hashPassword(password);
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) {
      await db
        .update(users)
        .set({
          passwordHash,
          isPlatformAdmin: true,
          failedLoginCount: 0,
          lockedUntil: null,
          ...(name ? { name } : {}),
          ...(resetTwoStep ? { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null } : {}),
        })
        .where(eq(users.id, existing.id));
      await db.delete(userSessions).where(eq(userSessions.userId, existing.id));
      console.log(
        resetTwoStep
          ? "Updated the account: new password, two-step sign-in turned off (set it up again at your next sign-in)."
          : "Updated the existing account: password reset and platform admin access granted.",
      );
    } else {
      await db.insert(users).values({ email, name: name || null, passwordHash, isPlatformAdmin: true });
      console.log("Created the platform admin account. Sign in at /login.");
    }
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Could not create the admin account:", err?.cause?.sqlMessage ?? err?.message ?? err);
  process.exit(1);
});
