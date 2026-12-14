/** Where Polly serves the PowerPoint add-in manifest, and the setup steps shown to organization admins. */

export const manifestPath = "/addin/manifest.xml";

export const m365Steps = [
  "Sign in to the Microsoft 365 admin center (admin.microsoft.com) as an admin who can manage Integrated apps.",
  "Go to Settings → Integrated apps → Upload custom apps.",
  "Choose Office Add-in, then upload the manifest file (or paste its link).",
  "Choose who gets it (everyone, or specific users or groups), then finish the wizard and deploy.",
  "The add-in can take up to a day to appear in PowerPoint.",
];

export const pptSteps = [
  "In PowerPoint, open the Home tab and select Add-ins (on some versions it's on the Insert tab).",
  "Under Admin Managed, choose Polly Live Poll. It's added to the current slide.",
  "Sign in with your Polly email and password, then pick a poll for the slide.",
];

/** A message an organization admin can forward to their IT department. */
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
