import QRCode from "qrcode";
import { getInviteCode } from "@/lib/invites";
import { appBaseUrl } from "@/lib/urls";
import { ShareBox } from "./ShareBox";

/** Lets a facilitator send out the poll's permanent QR code and link. */
export async function ShareSection(props: { pollId: number; pollName: string; tenantId: number; organization: string; /** Starts closed, where other things matter more. */ folded?: boolean }) {
  const code = await getInviteCode(props.tenantId, props.pollId);
  if (!code) return null;
  const url = `${await appBaseUrl()}/p/${code}`;
  const qrSvg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "Q" });
  const box = <ShareBox url={url} qrSvg={qrSvg} pollName={props.pollName} organization={props.organization} />;
  if (props.folded) {
    return (
      <details className="card share-box">
        <summary><strong>Share</strong> <span className="muted small">QR code, link and flyer to send out</span></summary>
        {box}
      </details>
    );
  }
  return (
    <section id="share" className="card share-box">
      <h2 className="h2-tight">Share this poll</h2>
      {box}
    </section>
  );
}
