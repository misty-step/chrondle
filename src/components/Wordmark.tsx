/** The gnomon forms the crossbar of the C. Keep the first letter selectable. */
export function Wordmark() {
  return (
    <>
      <svg className="sundial" viewBox="0 0 64 64" aria-hidden="true" width="64" height="64">
        <use href="/logo.svg#dial" />
      </svg>
      <span className="sr-only">C</span>hrondle
    </>
  );
}
