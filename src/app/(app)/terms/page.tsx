import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
import Link from "next/link";
import { LegalDocumentShell } from "@/components/legal/LegalDocumentShell";

export function generateMetadata(_: unknown, parent: ResolvingMetadata) {
  return pageMetadata(
    parent,
    "/terms",
    "Terms of Service | Chrondle",
    "Plain-English terms of service for Chrondle, operated by Misty Step under State of Tennessee law, covering open-source MIT licensing, accounts, and optional Stripe supporter subscriptions.",
  );
}

const SUMMARY_ITEMS = [
  {
    label: "Free to play",
    detail:
      "Every daily Classic and Order puzzle, the full Archive, Table, and your Atlas of Time are free to play.",
  },
  {
    label: "Open-source code",
    detail:
      "Chrondle's source code is published under the MIT License; Misty Step's brand marks and commissioned artwork remain ours.",
  },
  {
    label: "Voluntary support",
    detail:
      "Optional monthly or annual supporter plans are billed through Stripe and can be canceled anytime in Account Settings.",
  },
  {
    label: "Governing law",
    detail: "Operated by Misty Step under the laws of the State of Tennessee, United States.",
  },
];

const SECTIONS = [
  { id: "agreement", label: "Agreement" },
  { id: "accounts", label: "Accounts & continuity" },
  { id: "supporter-billing", label: "Supporter billing" },
  { id: "license-ip", label: "MIT license & artwork" },
  { id: "fair-play", label: "Fair play & conduct" },
  { id: "disclaimers", label: "Availability & liability" },
  { id: "governing-law", label: "Governing law & contact" },
];

export default function TermsPage() {
  return (
    <LegalDocumentShell
      title="Terms of Service"
      lead="These Terms govern your use of Chrondle (chrondle.app), operated by Misty Step. They are written in plain English so you know what to expect when you play, sign in, or support the project."
      updatedLabel="December 20, 2026"
      updatedIso="2026-12-20"
      summaryItems={SUMMARY_ITEMS}
      sections={SECTIONS}
      siblingHref="/privacy"
      siblingLabel="Read Privacy Policy"
    >
      <section className="legal-section" id="agreement">
        <div className="legal-section-heading">
          <span className="legal-section-number">01</span>
          <h2>Using Chrondle</h2>
        </div>
        <p>
          By accessing or playing Chrondle (the &ldquo;Service&rdquo;), you agree to these Terms of
          Service and our <Link href="/privacy">Privacy Policy</Link>. If you do not agree with
          these Terms, please do not use the Service.
        </p>
        <p>
          Chrondle is operated by <strong>Misty Step</strong> (Misty Step LLC). We may update these
          Terms as the game evolves; continued use after an update means you accept the revised
          Terms.
        </p>
      </section>

      <section className="legal-section" id="accounts">
        <div className="legal-section-heading">
          <span className="legal-section-number">02</span>
          <h2>Passwordless accounts &amp; Atlas sync</h2>
        </div>
        <p>
          You can play Chrondle as a guest with no account. If you create an account using Better
          Auth one-tap email sign-in links or device passkeys, you are responsible for keeping
          access to your email inbox and registered passkey devices secure.
        </p>
        <p>
          Signed-in accounts sync your puzzle history, streaks, and private Atlas of Time keepsakes
          (stored in Cloudflare R2) across devices. We may suspend or close an account that abuses
          the Service, attempts unauthorized access, or violates these Terms.
        </p>
      </section>

      <section className="legal-section" id="supporter-billing">
        <div className="legal-section-heading">
          <span className="legal-section-number">03</span>
          <h2>Optional supporter subscriptions</h2>
        </div>
        <p>
          Every Classic, Order, Archive, and Table puzzle is free to play. Optional Monthly
          ($0.99/month) and Annual ($9.99/year) supporter subscriptions help fund daily puzzle
          generation, historical event research, and ongoing maintenance.
        </p>
        <ul>
          <li>
            <strong>Billing &amp; renewal:</strong> Supporter plans are processed securely by{" "}
            <strong>Stripe</strong> and renew automatically at the end of each billing period unless
            you cancel beforehand.
          </li>
          <li>
            <strong>Cancel anytime:</strong> You can update your payment method or cancel your
            subscription at any time from <Link href="/settings">Account Settings</Link> via the
            Stripe Billing Portal. Cancellation stops future renewals; you keep supporter status
            through the end of your current paid period.
          </li>
          <li>
            <strong>Refunds:</strong> If you were charged by mistake or have a billing concern,
            email <a href="mailto:hello@mistystep.io">hello@mistystep.io</a> and we will help make
            it right.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="license-ip">
        <div className="legal-section-heading">
          <span className="legal-section-number">04</span>
          <h2>Open-source MIT license &amp; brand property</h2>
        </div>
        <p>
          Chrondle&apos;s source code is made available under the{" "}
          <a
            href="https://github.com/misty-step/chrondle/blob/master/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
          >
            MIT License
          </a>
          . You may use, copy, modify, and distribute the code in accordance with the terms of the
          MIT License.
        </p>
        <p>
          The MIT License applies to the repository&apos;s source code and does not grant rights to
          Misty Step&apos;s trademarks, the Chrondle name and wordmark, commissioned event
          illustrations, or the live hosted service at <code>chrondle.app</code>. Historical facts
          themselves belong to history; our curated clue prose and commissioned artwork remain the
          property of Misty Step unless noted otherwise.
        </p>
      </section>

      <section className="legal-section" id="fair-play">
        <div className="legal-section-heading">
          <span className="legal-section-number">05</span>
          <h2>Fair play &amp; acceptable use</h2>
        </div>
        <p>Please treat Chrondle and fellow players with respect. You agree not to:</p>
        <ul>
          <li>
            Use the Service for any unlawful purpose or attempt to disrupt, overload, or bypass our
            servers, authentication, or rate limits.
          </li>
          <li>
            Run automated scrapers, bots, or bulk extractors against live puzzles, unpublished
            schedules, or Cloudflare R2 media without our prior written permission.
          </li>
          <li>
            Attempt to access another player&apos;s account, private Atlas keepsakes, or billing
            information.
          </li>
        </ul>
      </section>

      <section className="legal-section" id="disclaimers">
        <div className="legal-section-heading">
          <span className="legal-section-number">06</span>
          <h2>Service availability &amp; limitation of liability</h2>
        </div>
        <p>
          Chrondle is provided on an &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; basis. While
          we work hard to keep daily puzzles accurate, well-sourced, and online—monitored with
          anonymous PostHog analytics and privacy-scrubbed Sentry error reporting—Misty Step makes
          no warranties, express or implied, regarding uninterrupted availability, historical
          precision, or fitness for a particular purpose. We may modify, pause, or discontinue
          features at any time.
        </p>
        <p>
          To the fullest extent permitted by law, Misty Step will not be liable for any indirect,
          incidental, special, consequential, or punitive damages, or any loss of data or streaks,
          arising out of or related to your use of Chrondle.
        </p>
      </section>

      <section className="legal-section" id="governing-law">
        <div className="legal-section-heading">
          <span className="legal-section-number">07</span>
          <h2>Governing law &amp; contact</h2>
        </div>
        <p>
          These Terms are governed by and construed in accordance with the laws of the{" "}
          <strong>State of Tennessee</strong>, United States, without regard to its conflict-of-law
          principles.
        </p>
        <p>
          Questions about these Terms or Chrondle? Email Misty Step at{" "}
          <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>.
        </p>
      </section>
    </LegalDocumentShell>
  );
}
