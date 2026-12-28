import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { appBaseUrl } from "@/lib/urls";

/** Loads the manifest to hand out. A local copy of Polly uses the development one (https://localhost:3000). */
export async function loadManifest(): Promise<{ xml: string; dev: boolean; appUrl: string }> {
  const appUrl = await appBaseUrl();
  const host = new URL(appUrl).hostname;
  const dev = host === "localhost" || host === "127.0.0.1";
  const xml = await readFile(path.join(process.cwd(), "addin", dev ? "manifest.dev.xml" : "manifest.xml"), "utf8");
  return { xml, dev, appUrl };
}
