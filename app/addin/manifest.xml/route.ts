import { readFile } from "node:fs/promises";
import path from "node:path";
import { appBaseUrl } from "@/lib/urls";

export const dynamic = "force-dynamic";

/**
 * Serves the PowerPoint add-in manifest so organization admins (and their
 * Microsoft 365 admins) can download it. A local copy of Polly serves the
 * development manifest, which points to https://localhost:3000.
 */
export async function GET() {
  const host = new URL(await appBaseUrl()).hostname;
  const dev = host === "localhost" || host === "127.0.0.1";
  const file = dev ? "manifest.dev.xml" : "manifest.xml";
  const xml = await readFile(path.join(process.cwd(), "addin", file), "utf8");
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${dev ? "polly-manifest-dev.xml" : "polly-manifest.xml"}"`,
      "Cache-Control": "no-cache",
    },
  });
}
