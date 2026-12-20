import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import "./legal.css";

export interface LegalSummaryItem {
  label: string;
  detail: string;
}

export interface LegalSectionLink {
  id: string;
  label: string;
}

interface LegalDocumentShellProps {
  title: string;
  lead: string;
  updatedLabel: string;
  updatedIso: string;
  summaryItems: LegalSummaryItem[];
  sections: LegalSectionLink[];
  siblingHref: string;
  siblingLabel: string;
  children: React.ReactNode;
}

export function LegalDocumentShell({
  title,
  lead,
  updatedLabel,
  updatedIso,
  summaryItems,
  sections,
  siblingHref,
  siblingLabel,
  children,
}: LegalDocumentShellProps) {
  return (
    <div className="legal-page">
      <AppHeader />
      <main className="legal-sheet">
        <header className="legal-header">
          <h1>{title}</h1>
          <p className="legal-lead">{lead}</p>
          <p className="legal-meta">
            <span>
              Updated <time dateTime={updatedIso}>{updatedLabel}</time>
            </span>
            <span>Operated by Misty Step</span>
            <a href="mailto:hello@mistystep.io">hello@mistystep.io</a>
          </p>
        </header>

        <dl className="legal-register" aria-label="Plain-English summary">
          {summaryItems.map((item) => (
            <div key={item.label} className="legal-register-row">
              <dt>{item.label}</dt>
              <dd>{item.detail}</dd>
            </div>
          ))}
        </dl>

        <nav className="legal-toc" aria-label="On this page">
          {sections.map((section, index) => (
            <a key={section.id} href={`#${section.id}`}>
              {String(index + 1).padStart(2, "0")} · {section.label}
            </a>
          ))}
        </nav>

        <div className="legal-body">{children}</div>

        <nav className="legal-switch" aria-label="Related pages">
          <Link href={siblingHref} className="legal-action">
            {siblingLabel}
          </Link>
          <Link href="/?all=1" className="legal-action">
            Back to today&apos;s edition
          </Link>
        </nav>
      </main>
      <Footer />
    </div>
  );
}
