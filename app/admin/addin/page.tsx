import { requireTenant } from "@/lib/auth/guards";
import { appBaseUrl } from "@/lib/urls";
import { itMessage, m365Steps, manifestPath, pptSteps } from "@/lib/addin-setup";
import { CopyBox } from "./CopyBox";

export const metadata = { title: "PowerPoint add-in · Polly" };

export default async function AddinSetupPage() {
  const ctx = await requireTenant(["admin"]);
  const manifestUrl = `${await appBaseUrl()}${manifestPath}`;

  return (
    <>
      <h1>PowerPoint add-in</h1>
      <p className="lead">
        The Polly add-in puts polls right on your slides. The join code shows on the first Polly slide, and each
        question opens and closes as you move through the slideshow. It works in PowerPoint for Windows, Mac and the web.
      </p>

      <section className="card addin-section">
        <h2 className="h2-tight">1. Get the manifest file</h2>
        <p>Your Microsoft 365 admin installs the add-in once for your whole organization using this file.</p>
        <p className="row">
          <a className="btn" href={manifestPath} download>Download manifest</a>
          <code className="small">{manifestUrl}</code>
        </p>
      </section>

      <section className="card addin-section">
        <h2 className="h2-tight">2. Ask your Microsoft 365 admin to deploy it</h2>
        <ol className="steps">
          {m365Steps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="muted small">If someone else manages Microsoft 365 for {ctx.tenant.name}, send them this message:</p>
        <CopyBox text={itMessage(ctx.tenant.name, manifestUrl)} label="Message for your IT department" />
      </section>

      <section className="card addin-section">
        <h2 className="h2-tight">3. Add a poll to a slide</h2>
        <ol className="steps">
          {pptSteps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="muted small">
          Want to try it before it&apos;s deployed? In PowerPoint for the web, select Home → Add-ins → More Add-ins → My
          Add-ins → Upload My Add-in, and upload the manifest file.
        </p>
      </section>
    </>
  );
}
