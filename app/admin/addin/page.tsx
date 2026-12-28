import Link from "next/link";
import { headers } from "next/headers";
import { requireTenant } from "@/lib/auth/guards";
import { appBaseUrl } from "@/lib/urls";
import {
  browserSteps,
  checkFirstSteps,
  itMessage,
  m365Steps,
  macFolder,
  macSteps,
  manifestPath,
  platformFromUserAgent,
  pptSteps,
  setupOption,
  setupOptions,
  webSteps,
  windowsSetupPath,
  windowsSteps,
} from "@/lib/addin-setup";
import { CopyBox } from "./CopyBox";

export const metadata = { title: "PowerPoint add-in · Polly" };

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="steps">
      {items.map((s) => <li key={s}>{s}</li>)}
    </ol>
  );
}

export default async function AddinSetupPage({ searchParams }: { searchParams: Promise<{ how?: string }> }) {
  const ctx = await requireTenant();
  const how = setupOption((await searchParams).how, platformFromUserAgent((await headers()).get("user-agent")));
  const manifestUrl = `${await appBaseUrl()}${manifestPath}`;

  return (
    <>
      <h1>PowerPoint add-in</h1>
      <p className="lead">
        The Polly add-in puts polls right on your slides. The join code shows on the first Polly slide, and each
        question opens and closes as you move through the slideshow.
      </p>

      <section className="card addin-section">
        <h2>1. Check whether you already have it</h2>
        <Steps items={checkFirstSteps} />
      </section>

      <section className="card addin-section">
        <h2>2. Install it</h2>
        <p>You don&apos;t need a Microsoft 365 work account to install Polly yourself. How do you use PowerPoint?</p>
        <nav className="setup-tabs" aria-label="How you use PowerPoint">
          {setupOptions.map((o) => (
            <Link key={o.id} href={`/admin/addin?how=${o.id}`} scroll={false} aria-current={o.id === how ? "page" : undefined}>
              {o.label}
            </Link>
          ))}
        </nav>

        {how === "windows" && (
          <>
            <p><a className="btn" href={windowsSetupPath} download>Download for Windows</a></p>
            <Steps items={windowsSteps} />
            <p className="muted small">
              The setup file adds Polly for your Windows account only and doesn&apos;t need administrator rights. Open it again to
              remove Polly. If your organization blocks it, use PowerPoint for the web or ask your IT department.
            </p>
          </>
        )}
        {how === "mac" && (
          <>
            <p><a className="btn" href={manifestPath} download>Download for Mac</a></p>
            <Steps items={macSteps} />
            <CopyBox text={macFolder} label="Folder to open in Finder" />
          </>
        )}
        {how === "web" && (
          <>
            <p><a className="btn" href={manifestPath} download>Download add-in file</a></p>
            <Steps items={webSteps} />
          </>
        )}
        {how === "it" && (
          <>
            <p>
              A Microsoft 365 admin can install Polly for everyone at once. It only reaches people who sign in to PowerPoint with
              a work account in {ctx.tenant.name}. Send them this message:
            </p>
            <CopyBox text={itMessage(ctx.tenant.name, manifestUrl)} label="Message for your IT department" />
            <details>
              <summary>I&apos;m the Microsoft 365 admin</summary>
              <Steps items={m365Steps} />
              <p><a className="btn-secondary" href={manifestPath} download>Download manifest</a></p>
            </details>
          </>
        )}
        {how === "browser" && (
          <>
            <p>Presenting now, or can&apos;t install the add-in? Polly runs in any up-to-date web browser.</p>
            <Steps items={browserSteps} />
            <p><Link className="btn" href="/admin">Go to your polls</Link></p>
          </>
        )}
      </section>

      <section className="card addin-section">
        <h2>3. Add a poll to a slide</h2>
        <Steps items={pptSteps} />
        <p className="muted small">
          Install Polly on the computer you&apos;ll present from, and run through your slides there before the event.
        </p>
      </section>

      <section className="card addin-section">
        <h2>Which versions of PowerPoint work?</h2>
        <p>
          Polly is made for Microsoft 365, PowerPoint 2021 or later, and PowerPoint for the web. PowerPoint 2019 and older may
          show Polly in the menu but leave the box on the slide blank. If yours isn&apos;t compatible, update PowerPoint
          or <Link href="/admin/addin?how=browser" scroll={false}>run Polly without the add-in</Link>.
        </p>
      </section>
    </>
  );
}
