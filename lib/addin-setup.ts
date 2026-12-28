/** Where Polly serves the PowerPoint add-in downloads, and the setup steps shown to admins and facilitators. */

export const manifestPath = "/addin/manifest.xml";
export const windowsSetupPath = "/addin/setup-windows";

/** The tabs on the setup page: how someone gets Polly into PowerPoint. */
export const setupOptions = [
  { id: "windows", label: "Windows" },
  { id: "mac", label: "Mac" },
  { id: "web", label: "PowerPoint for the web" },
  { id: "it", label: "My IT department installs it" },
  { id: "browser", label: "Without the add-in" },
] as const;

export type SetupOption = (typeof setupOptions)[number]["id"];

/** Best first tab for this computer. */
export function platformFromUserAgent(ua: string | null | undefined): "windows" | "mac" | "web" {
  if (/Windows NT/i.test(ua ?? "")) return "windows";
  if (/Macintosh/i.test(ua ?? "")) return "mac";
  return "web";
}

/** The chosen tab, or the fallback when it's missing or unknown. */
export function setupOption(value: unknown, fallback: SetupOption): SetupOption {
  return setupOptions.find((o) => o.id === value)?.id ?? fallback;
}

/** What to try before installing anything. */
export const checkFirstSteps = [
  "Close every PowerPoint window, then open PowerPoint again.",
  "Open a presentation, go to Home → Add-ins (on some versions, Insert → My Add-ins), and look for Polly Live Poll under Admin Managed.",
  "If your organization installs Polly for you, check that PowerPoint is signed in with your work account (File → Account). A new deployment can take up to a day to appear.",
];

export const windowsSteps = [
  "Download the setup file and open it. Windows or your browser may warn that the file isn't commonly downloaded or comes from an unknown publisher. If you downloaded it from this page, choose Keep, then More info → Run anyway.",
  "When the window says Done, close every PowerPoint window and open PowerPoint again.",
  "Open a presentation, go to Home → Add-ins (or Insert → My Add-ins), and choose Polly Live Poll under Developer Add-ins.",
];

export const macSteps = [
  "Download the add-in file and close PowerPoint.",
  "In Finder, choose Go → Go to Folder, paste the folder below and press Return.",
  "If there's no folder named wef there, create it. Move the downloaded file into wef.",
  "Open PowerPoint and a presentation. Go to Home → Add-ins (or the arrow next to Insert → My Add-ins) and choose Polly Live Poll.",
];
export const macFolder = "~/Library/Containers/com.microsoft.Powerpoint/Data/Documents";

export const webSteps = [
  "Download the add-in file.",
  "Open your presentation in PowerPoint for the web. A free personal Microsoft account should work.",
  "Go to Home → Add-ins → More Add-ins → My Add-ins → Upload My Add-in, and choose the file.",
  "Polly is added to this browser only. If it's missing later or on another computer, upload the file again.",
];

export const browserSteps = [
  "Open a poll from the Polls page and select Start live session.",
  "Select Open presenter view and move that window to the projector or shared screen.",
  "Switch between your slides and the presenter window as you go. A presentation clicker works in the presenter view.",
];

export const m365Steps = [
  "Sign in to the Microsoft 365 admin center (admin.microsoft.com) as an admin who can manage Integrated apps.",
  "Go to Settings → Integrated apps → Upload custom apps.",
  "Choose Office Add-in, then upload the manifest file (or paste its link).",
  "Choose who gets it (everyone, or specific users or groups), then finish the wizard and deploy.",
  "The add-in can take up to a day to appear in PowerPoint.",
];

export const pptSteps = [
  "In PowerPoint, go to the slide you want, open Home → Add-ins (or Insert → My Add-ins) and choose Polly Live Poll.",
  "Resize the Polly box to fill the slide, then sign in to Polly.",
  "Pick a poll and what this slide shows, then select Save for this slide.",
];

/** A message an admin or facilitator can forward to their IT department. */
export function itMessage(orgName: string, manifestUrl: string): string {
  return [
    `Hi,`,
    ``,
    `${orgName} uses Polly for live audience polls in PowerPoint. Could you deploy the Polly PowerPoint add-in to our Microsoft 365 users?`,
    ``,
    `Manifest file: ${manifestUrl}`,
    ``,
    ...m365Steps.map((s, i) => `${i + 1}. ${s}`),
    ``,
    `It's a content add-in for PowerPoint (Windows, Mac and the web). It loads from polly.oucsda.org and needs no other installation.`,
    ``,
    `Thank you!`,
  ].join("\n");
}
