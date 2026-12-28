import { loadManifest } from "@/lib/addin-manifest";

export const dynamic = "force-dynamic";

/**
 * Serves the PowerPoint add-in manifest, for Microsoft 365 admins and for people
 * who install the add-in themselves on a Mac or in PowerPoint for the web.
 */
export async function GET() {
  const { xml, dev } = await loadManifest();
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${dev ? "polly-manifest-dev.xml" : "polly-manifest.xml"}"`,
      "Cache-Control": "no-cache",
    },
  });
}
