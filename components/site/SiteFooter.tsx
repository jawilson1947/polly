import { COMPANY } from "@/lib/site";
import { InfoLink } from "./InfoLink";

/** Goes on every page except slides and the presenter view, which an audience sees. */
export function SiteFooter({ onDark = false }: { onDark?: boolean }) {
  return (
    <footer className={`site-footer${onDark ? " site-footer-dark" : ""}`}>
      <nav aria-label="About this site">
        <InfoLink id="about" />
        <InfoLink id="privacy" />
        <InfoLink id="support" />
      </nav>
      <p>© {new Date().getFullYear()} {COMPANY}</p>
    </footer>
  );
}
