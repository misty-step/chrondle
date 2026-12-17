import Link from "next/link";
import { Wordmark } from "./Wordmark";

export function Footer() {
  return (
    <footer className="harbor">
      <div className="colophon">
        <div>
          <Link href="/?all=1" className="wordmark" aria-label="Chrondle">
            <Wordmark />
          </Link>
          <span className="maker">
            By{" "}
            <a href="https://mistystep.io" target="_blank" rel="noopener noreferrer">
              Misty Step
            </a>
          </span>
        </div>
        <nav aria-label="Footer navigation">
          <div>
            <span className="imprint">The game</span>
            <Link href="/atlas">Atlas of Time</Link>
            <Link href="/archive">Puzzle archive</Link>
            <Link href="/changelog" title="View changelog">
              Changelog · v{process.env.NEXT_PUBLIC_APP_VERSION}
            </Link>
          </div>
          <div>
            <span className="imprint">© {new Date().getFullYear()}</span>
            <a href="mailto:hello@mistystep.io">Contact</a>
            <span className="fine-print">
              <Link href="/legal/privacy">Privacy</Link>
              <Link href="/legal/terms">Terms</Link>
            </span>
          </div>
        </nav>
      </div>
      <div className="seascape" aria-hidden="true" />
    </footer>
  );
}
