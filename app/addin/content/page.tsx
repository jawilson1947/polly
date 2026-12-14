import { AddinApp } from "./AddinApp";

export const metadata = { title: "Polly Live Poll" };

export default function AddinContentPage() {
  return (
    <div className="addin-root">
      <AddinApp />
    </div>
  );
}
