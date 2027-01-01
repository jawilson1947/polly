import type { ReactNode } from "react";
import { COMPANY, PRIVACY_UPDATED, SUPPORT_EMAIL, SUPPORT_HOURS, SUPPORT_PHONE, SUPPORT_PHONE_LINK, USER_GUIDE_PATH } from "@/lib/site";

/** The text of the About, Privacy and Support pages. The footer's pop-ups show the same text. */
export type InfoId = "about" | "privacy" | "support";

const email = <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>;
const phone = <a href={SUPPORT_PHONE_LINK}>{SUPPORT_PHONE}</a>;

function About() {
  return (
    <>
      <p>
        Polly lets a live audience answer questions on their own phones while you present. Results appear on your slides as
        people respond, so everyone in the room can take part, not only the people who speak up.
      </p>
      <h3>How it works</h3>
      <ol>
        <li><strong>Build a poll.</strong> Write your questions on the Polly website: yes or no, pick from a list, or type an answer.</li>
        <li><strong>Add it to your slides.</strong> The Polly add-in puts each question on a PowerPoint slide. You can also run a poll in a web browser, without PowerPoint.</li>
        <li><strong>Present.</strong> People scan a code to join. They don&apos;t need an app or an account. Questions open and close as you move through your slides.</li>
      </ol>
      <h3>Who it&apos;s for</h3>
      <p>Churches, businesses, community groups and anyone who speaks to a room and wants to hear back from it.</p>
      <h3>Who we are</h3>
      <p>Polly is made and run by {COMPANY}. Reach us at {email} or {phone}.</p>
      <p className="small muted">PowerPoint and Microsoft 365 are trademarks of Microsoft. Polly isn&apos;t affiliated with or endorsed by Microsoft.</p>
    </>
  );
}

function Support() {
  return (
    <>
      <div className="contact">
        <p><strong>Email</strong><br />{email}</p>
        <p><strong>Phone</strong><br />{phone}</p>
        <p><strong>Hours</strong><br />{SUPPORT_HOURS}</p>
      </div>
      <h3>User Guide</h3>
      <p>Step-by-step instructions with pictures, for facilitators and organization admins.</p>
      <p><a className="btn" href={USER_GUIDE_PATH} download>Download the User Guide</a> <span className="small muted">PDF, 16 pages, 1.8 MB</span></p>
      <h3>Contact us</h3>
      <p>When you write, tell us your organization&apos;s name, what you were doing and what you saw. A screenshot helps. Please don&apos;t send passwords or card numbers.</p>
      <h3>I&apos;m trying to join a poll</h3>
      <ul>
        <li><strong>The code isn&apos;t found.</strong> Check it against the screen. Codes have six letters and numbers, and stop working if the session is deleted.</li>
        <li><strong>The question hasn&apos;t appeared.</strong> Keep the page open. It shows up when the presenter opens it.</li>
        <li><strong>I want to change my answer.</strong> You can, until the question closes.</li>
      </ul>
      <h3>I&apos;m a facilitator or admin</h3>
      <ul>
        <li><strong>Polly isn&apos;t in PowerPoint.</strong> Sign in and open <strong>PowerPoint add-in</strong> for steps for your computer. If you&apos;re about to present, you can run the poll in your browser instead.</li>
        <li><strong>I forgot my password.</strong> Choose <strong>Forgot your password?</strong> on the sign-in page.</li>
        <li><strong>I lost the phone I use for two-step sign-in.</strong> Use one of your recovery codes. If you don&apos;t have them, ask your organization&apos;s Polly admin to reset it, or contact us.</li>
        <li><strong>I need an account.</strong> Ask your organization&apos;s Polly admin to invite you. To set up a new organization, contact us.</li>
        <li><strong>I have a question about a payment.</strong> Contact us with your organization&apos;s name and the receipt number, if you have one.</li>
      </ul>
    </>
  );
}

function Privacy() {
  return (
    <>
      <p className="small muted">Last updated {PRIVACY_UPDATED}</p>
      <p>This explains what Polly collects, why, and what you can ask us to do with it. Polly is run by {COMPANY} (&ldquo;we&rdquo;).</p>
      <h3>If you answer a poll</h3>
      <ul>
        <li><strong>Most polls are anonymous.</strong> We save your answers, the kind of browser you use, when you joined, and a random ID that lets your phone change its own answer without being counted twice.</li>
        <li><strong>Some polls ask for your name or email.</strong> The form tells you before you join. What you enter is saved with your answers for the organization running the poll.</li>
        <li><strong>Typed answers may be shown on the presenter&apos;s screen,</strong> so don&apos;t type anything you want to keep private.</li>
      </ul>
      <h3>If you have a Polly account</h3>
      <p>
        We save your name, email address, organization and role, the polls you make, and a scrambled form of your password that
        we can&apos;t read. When you sign in, we record the time, your IP address and your browser to help keep accounts safe. If you
        sign in with Google, Google tells us your name and email address.
      </p>
      <h3>If you pay for Polly</h3>
      <p>
        You pay on a page run by Clover, our payment processor. <strong>We never see or store your card number.</strong> We keep the
        amount, date and plan, and the email address you give for a receipt.
      </p>
      <h3>How we use it</h3>
      <p>To run polls, show results, keep accounts secure, send account and billing emails, and help when you contact us. We don&apos;t sell personal information, show ads or use it to track you on other websites.</p>
      <h3>Who can see it</h3>
      <ul>
        <li><strong>The organization running a poll</strong> can see its results and, if the poll asks for them, names and email addresses.</li>
        <li><strong>Our staff,</strong> when they need to run or support Polly.</li>
        <li>
          <strong>Companies that help us run Polly,</strong> only as needed for their part: Vercel (website hosting), Bluehost (database
          server), Ably (live updates), SendGrid (email) and Clover (payments). Microsoft provides code the PowerPoint add-in needs,
          and Google handles sign-in if you choose it. They may handle technical details such as your IP address.
        </li>
        <li><strong>Others, if the law requires it.</strong></li>
      </ul>
      <h3>Cookies</h3>
      <p>
        We use cookies and similar browser storage only to run Polly: to keep you signed in, remember your organization and
        settings, and recognize your phone during a poll. We don&apos;t use advertising or tracking cookies.
      </p>
      <h3>How long we keep it</h3>
      <p>
        We keep poll answers, names and email addresses until the organization deletes the session or asks us to delete them. We
        keep account details while the account is in use, and payment records as long as tax and accounting rules require. Deleted
        information can stay in backups for a while before it&apos;s overwritten.
      </p>
      <h3>Your choices</h3>
      <p>
        Write to {email} to ask for a copy of your information, or to have it corrected or deleted. We may need to confirm who you
        are, and to check with the organization that ran the poll. Answers to an anonymous poll usually can&apos;t be traced back to you,
        so we may not be able to find them.
      </p>
      <h3>Children</h3>
      <p>Polly isn&apos;t intended for children under 13, and we don&apos;t knowingly collect their information. If you think a child has given us personal information, tell us and we&apos;ll delete it.</p>
      <h3>Security</h3>
      <p>Polly uses encrypted connections and limits who can reach your information. No online service can promise perfect security.</p>
      <h3>Changes and questions</h3>
      <p>If we change this page, we&apos;ll update the date at the top. Questions? Write to {email} or call {phone}, {SUPPORT_HOURS}.</p>
    </>
  );
}

export const INFO: Record<InfoId, { label: string; title: string; body: () => ReactNode }> = {
  about: { label: "About", title: "About Polly", body: About },
  privacy: { label: "Privacy", title: "Privacy", body: Privacy },
  support: { label: "Support", title: "Support", body: Support },
};
