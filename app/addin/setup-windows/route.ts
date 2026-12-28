import { loadManifest } from "@/lib/addin-manifest";
import { windowsSetupScript } from "@/lib/addin-windows";

export const dynamic = "force-dynamic";

/** Serves the setup file that adds Polly to PowerPoint on Windows without a Microsoft 365 admin. */
export async function GET() {
  const { xml, dev, appUrl } = await loadManifest();
  return new Response(windowsSetupScript(xml, { appUrl, dev }), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${dev ? "polly-setup-dev.cmd" : "polly-setup.cmd"}"`,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
