"use client";

import Link from "next/link";
import { useCopyEmail } from "@/hooks/useCopyEmail";
import { Wordmark } from "./Wordmark";

export function Footer() {
  const { hasCopied, copy, email } = useCopyEmail("hello@mistystep.io");
  return (
    <footer className="harbor">
      <div className="colophon">
        <div>
          <Link href="/?all=1" className="wordmark" aria-label="Chrondle">
            <Wordmark />
          </Link>
          <a
            className="maker"
            href="https://mistystep.io"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg width="23" height="18" viewBox="0 0 31 24" fill="currentColor" aria-hidden="true">
              <path d="M0 21 12 3l3 5-9 13zm9 0L21 2l10 19h-6l-5-10-6 10z" />
              <circle cx="5" cy="5" r="3" fill="var(--sun)" />
            </svg>
            A Misty Step project
          </a>
        </div>
        <nav aria-label="Footer navigation">
          <div>
            <span className="imprint">The game</span>
            <Link href="/archive">Puzzle archive</Link>
            <Link href="/changelog" title="View changelog">
              Changelog · v{process.env.NEXT_PUBLIC_APP_VERSION}
            </Link>
          </div>
          <div>
            <span className="imprint">Get in touch</span>
            <a href={"mailto:" + email}>{email}</a>
            <button
              type="button"
              onClick={() => void copy()}
              aria-label={hasCopied ? "Support email copied" : "Copy support email address"}
            >
              {hasCopied ? "Email copied" : "Copy address"}
            </button>
          </div>
          <div>
            <span className="imprint">© {new Date().getFullYear()}</span>
            <Link href="/legal/privacy">Privacy</Link>
            <Link href="/legal/terms">Terms</Link>
          </div>
        </nav>
      </div>
      <div className="seascape" aria-hidden="true" />
    </footer>
  );
}
