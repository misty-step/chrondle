// A printed astrolabe. The hands are fixed, never driven by a puzzle date.
export function Chronometer() {
  return (
    <svg
      className="chrono-dial"
      aria-hidden="true"
      viewBox="-124 -124 248 248"
      fill="none"
      stroke="currentColor"
      strokeWidth=".8"
    >
      <defs>
        <pattern
          id="engraving"
          width="3.2"
          height="3.2"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(27)"
        >
          <path d="M0 0V4" strokeWidth="1.4" />
        </pattern>
      </defs>
      <circle r="116" strokeWidth="1.25" />
      <circle r="112" />
      <circle r="95" />
      <circle r="92" />
      {Array.from({ length: 120 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 3})`}
          d={i % 10 === 0 ? "M0-111V-95" : i % 5 === 0 ? "M0-111V-100" : "M0-111V-106"}
          strokeWidth={i % 10 === 0 ? 2 : 0.65}
        />
      ))}
      <path d="M-91 0H91 M0-91V91" strokeDasharray="2 3" />
      <g transform="rotate(-24)">
        <ellipse rx="43" ry="91" />
        <ellipse rx="91" ry="43" />
        <circle r="62" strokeDasharray="1 2" />
        <circle r="31" />
        <circle cx="-66" cy="-30" r="14" fill="url(#engraving)" />
        <circle cx="64" cy="31" r="9" fill="currentColor" />
      </g>
      <path d="M0-31A31 31 0 0 0 0 31A20 31 0 0 0 0-31" fill="url(#engraving)" />
      <g stroke="var(--mb-accent)" fill="var(--mb-accent)" transform="rotate(39)">
        <path d="M0-119L5 0L0 70L-5 0Z" />
        <path d="M0-108L3 0L0 60Z" fill="var(--mb-surface)" stroke="none" />
        <circle r="9" fill="var(--mb-surface)" strokeWidth="2" />
        <circle r="4" />
      </g>
    </svg>
  );
}
