/** The flying hourglass stands apart so the full name stays readable. */
export function Wordmark() {
  return (
    <>
      <svg className="timeglass" viewBox="0 0 112 76" aria-hidden="true" width="112" height="76">
        <use href="/logo.svg#glass" />
      </svg>
      Chrondle
    </>
  );
}
