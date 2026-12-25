import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
import Link from "next/link";
import { LegalDocumentShell } from "@/components/legal/LegalDocumentShell";

export function generateMetadata(_: unknown, parent: ResolvingMetadata) {
  return pageMetadata(
    parent,
    "/privacy",
    "Privacy Policy | Chrondle",
    "Plain-English privacy policy for Chrondle, operated by Misty Step: passwordless sign-in, Cloudflare R2 Atlas storage, Stripe billing, anonymous PostHog analytics, and scrubbed Sentry error reporting.",
  );
}

const SUMMARY_ITEMS = [
  {
    label: "No sign-up wall",
    detail:
      "Play daily Classic, Order, the Archive, Table, and your local Atlas immediately without creating an account.",
  },
  {
    label: "Passwordless sign-in",
    detail:
      "When you sign in, Chrondle uses one-tap email links or device passkeys—no passwords are ever created or stored.",
  },
  {
    label: "Private sync & billing",
    detail:
      "Your signed-in Atlas keepsakes sync privately across devices, and optional supporter subscriptions run through Stripe.",
  },
  {
    label: "No ads or data selling",
    detail:
      "Usage metrics stay anonymous with Do Not Track honored, and crash reports strip personal details before leaving your browser.",
  },
];

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "accounts", label: "Accounts & passkeys" },
  { id: "gameplay-atlas", label: "Gameplay & Atlas storage" },
  { id: "billing", label: "Supporter billing" },
  { id: "analytics-errors", label: "Analytics & error reporting" },
  { id: "retention-choices", label: "Your choices & deletion" },
  { id: "contact", label: "Contact" },
];

export default function PrivacyPage() {
  return (
    <LegalDocumentShell
      title="Privacy Policy"
      lead="Chrondle is operated by Misty Step. We collect only what is needed to run the game, sync your progress when you sign in, process optional supporter subscriptions, and fix bugs—never to sell your data or build ad profiles."
      updatedLabel="December 20, 2026"
      updatedIso="2026-12-20"
      summaryItems={SUMMARY_ITEMS}
      sections={SECTIONS}
      siblingHref="/terms"
      siblingLabel="Read Terms of Service"
    >
      <section className="legal-section" id="overview">
        <div className="legal-section-heading">
          <span className="legal-section-number">01</span>
          <h2>Who operates Chrondle</h2>
        </div>
        <p>
          Chrondle (<code>chrondle.app</code>) is operated by <strong>Misty Step</strong> (Misty
          Step LLC). This policy explains what information is saved on your device or processed by
          our service providers when you play Chrondle, sign in, or become an optional supporter.
        </p>
        <p>
          We practice data minimalism: you do not need an account to play today&apos;s puzzles, the
          archive, or Table with friends. We never sell, rent, or trade your personal information,
          and we do not run third-party advertising trackers.
        </p>
      </section>

      <section className="legal-section" id="accounts">
        <div className="legal-section-heading">
          <span className="legal-section-number">02</span>
          <h2>Passwordless accounts &amp; device passkeys</h2>
        </div>
        <p>
          When you choose to sign in so your progress follows you across devices, authentication is
          handled by our self-hosted <strong>Better Auth</strong> system backed by{" "}
          <strong>Cloudflare D1</strong>:
        </p>
        <ul>
          <li>
            <strong>Email sign-in links:</strong> If you sign in by email, we store your email
            address and send a one-time sign-in link (valid for ten minutes) through Cloudflare
            Email Sending. We never create or store a password.
          </li>
          <li>
            <strong>Device passkeys:</strong> If you sign in with a passkey, your device&apos;s
            built-in authenticator (such as Touch ID, Face ID, or Windows Hello) keeps the private
            key on your device. We store only the public key credential metadata needed to verify
            future sign-ins.
          </li>
          <li>
            <strong>Essential session cookies:</strong> Signing in sets secure, first-party session
            cookies so Chrondle remembers who you are between visits. You can manage linked emails,
            passkeys, or sign out anytime in <Link href="/settings">Account Settings</Link>.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="gameplay-atlas">
        <div className="legal-section-heading">
          <span className="legal-section-number">03</span>
          <h2>Gameplay progress &amp; Cloudflare R2 Atlas storage</h2>
        </div>
        <p>
          To keep the game responsive—even if your connection drops—Chrondle stores your immediate
          drafts, theme choice (System, Light, or Dark), sound preference, and guest progress in
          your browser&apos;s local storage.
        </p>
        <ul>
          <li>
            <strong>Streaks &amp; completed puzzles:</strong> When you are signed in, your completed
            Classic and Order puzzles, streaks, and scores sync to your player profile so your
            history stays intact across devices.
          </li>
          <li>
            <strong>Atlas of Time keepsakes:</strong> As a guest, your collected stories, favorites,
            and personal milestones stay in your browser. When you sign in, Chrondle merges that
            browser&apos;s guest collection into your private account Atlas and stores an encrypted
            copy in <strong>Cloudflare R2</strong> object storage so you can open your Atlas on any
            device. Unfinished games and Table hands are never added to your Atlas.
          </li>
          <li>
            <strong>Table party rooms:</strong> Table matches use temporary room codes so friends
            can play together without accounts and do not alter your daily streak or Atlas.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="billing">
        <div className="legal-section-heading">
          <span className="legal-section-number">04</span>
          <h2>Optional supporter billing via Stripe</h2>
        </div>
        <p>
          Every Classic, Order, Archive, and Table puzzle is free to play. If you choose to become a
          Monthly or Annual Supporter on our <Link href="/pricing">Support Chrondle</Link> page,
          payments are processed directly by <strong>Stripe</strong>.
        </p>
        <ul>
          <li>
            Stripe collects and secures your payment card, billing address, and tax details under{" "}
            <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer">
              Stripe&apos;s Privacy Policy
            </a>
            . Chrondle never receives or stores your full payment card number.
          </li>
          <li>
            We store only your Stripe customer ID, subscription status, and plan interval so we can
            display your supporter status and open the self-service Stripe Billing Portal from{" "}
            <Link href="/settings">Account Settings</Link>.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="analytics-errors">
        <div className="legal-section-heading">
          <span className="legal-section-number">05</span>
          <h2>Anonymous analytics (PostHog) &amp; error reporting (Sentry)</h2>
        </div>
        <p>
          We use two tightly scoped observability tools to keep puzzle difficulty fair and catch
          software bugs quickly:
        </p>
        <ul>
          <li>
            <strong>PostHog product analytics:</strong> Measures anonymous page visits and
            high-level gameplay milestones (such as puzzle starts and completions) proxied through
            Chrondle with authentication cookies stripped before forwarding. Person profiles and
            GeoIP lookups are disabled, IP addresses are zeroed, Do Not Track is respected, session
            recording and autocapture are turned off, and a browser-scoped anonymous cookie expires
            after 30 days. We never attach your account, email, guesses, clue text, or URL query
            strings to analytics events.
          </li>
          <li>
            <strong>Sentry error reporting:</strong> Receives sanitized browser crash reports and
            stack traces so we can fix regressions. User info, cookies, HTTP headers, and URL query
            strings are disabled, credentials are omitted, and email addresses or auth tokens are
            redacted before any report leaves your browser.
          </li>
        </ul>
        <p>
          If PostHog or Sentry is blocked by your browser or unavailable, Chrondle continues working
          normally without interruption.
        </p>
      </section>

      <section className="legal-section" id="retention-choices">
        <div className="legal-section-heading">
          <span className="legal-section-number">06</span>
          <h2>Retention, security &amp; your choices</h2>
        </div>
        <ul>
          <li>
            <strong>Play anonymously:</strong> You can clear your browser&apos;s local storage at
            any time to reset local drafts and guest Atlas data.
          </li>
          <li>
            <strong>Manage or cancel billing:</strong> Supporters can cancel or update payment
            methods anytime in <Link href="/settings">Account Settings</Link>.
          </li>
          <li>
            <strong>Export or delete your account:</strong> Email{" "}
            <a href="mailto:hello@mistystep.io">hello@mistystep.io</a> from your account email (or
            with your account details) to request a copy or permanent deletion of your Better Auth
            account, gameplay history, and Cloudflare R2 Atlas data. We retain billing records only
            as required for tax and accounting compliance.
          </li>
          <li>
            <strong>Children&apos;s privacy:</strong> Chrondle is not directed to children under 13,
            and we do not knowingly collect personal information from children under 13.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="contact">
        <div className="legal-section-heading">
          <span className="legal-section-number">07</span>
          <h2>Questions or policy updates</h2>
        </div>
        <p>
          If we make material changes to this Privacy Policy, we will update the date at the top of
          this page. For any privacy question or deletion request, email Misty Step directly at{" "}
          <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>.
        </p>
      </section>
    </LegalDocumentShell>
  );
}
