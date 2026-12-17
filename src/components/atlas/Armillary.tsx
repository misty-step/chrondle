// Celestial frontispiece for the empty book. Never used in place of event art.
export function Armillary() {
  return (
    <svg
      viewBox="-260 -210 520 420"
      className="armillary"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      <defs>
        <pattern
          id="hatch"
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(32)"
        >
          <path d="M0 0V3" strokeWidth="1.2" />
        </pattern>
        <pattern id="speck" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle r=".9" cx="2" cy="2" fill="currentColor" stroke="none" />
        </pattern>
        <path
          id="north"
          d="M0-12 2-2 9 0 2 2 0 12 -2 2 -9 0 -2-2Z"
          fill="currentColor"
          stroke="none"
        />
      </defs>
      <circle r="175" strokeDasharray="1 4" />
      <circle r="158" />
      <circle r="154" strokeWidth=".6" />
      <circle r="141" />
      <g className="graduations">
        {Array.from({ length: 180 }, (_, i) => (
          <path
            d={i % 5 ? "M0 -154v5" : "M0 -154v13"}
            key={i}
            transform={"rotate(" + i * 2 + ")"}
            strokeWidth={i % 5 ? 0.75 : 1.45}
          />
        ))}
      </g>
      <path d="M-236 0H236M0 -201V201" strokeWidth=".7" />
      <g transform="rotate(22)">
        <path d="M0-175V175" strokeWidth="1.7" />
        <circle r="115" fill="var(--mb-canvas)" strokeWidth="2" />
        <circle r="114" fill="url(#speck)" opacity=".32" />
        <path
          d="M-88 -74A115 115 0 1 0 88 -74Q-15 89 -88 -74"
          fill="url(#hatch)"
          opacity=".55"
          stroke="none"
        />
        {[29, 56, 79, 98, 111].map((n) => (
          <ellipse key={n} ry="115" rx={n} strokeWidth=".8" />
        ))}
        {[-100, -74, -40, 0, 40, 74, 100].map((n) => (
          <ellipse
            key={n}
            cy={n}
            rx={Math.sqrt(115 * 115 - n * n)}
            ry={Math.sqrt(115 * 115 - n * n) / 7}
            strokeWidth=".8"
          />
        ))}
        <ellipse rx="137" ry="24" strokeWidth="3" />
      </g>
      <g transform="rotate(-28)">
        <ellipse rx="224" ry="55" stroke="var(--mb-accent-text)" strokeWidth="1.4" />
        <ellipse rx="224" ry="59" stroke="var(--mb-accent-text)" strokeWidth=".6" />
        <circle
          cx="189"
          cy="-30"
          r="23"
          fill="var(--sun)"
          stroke="var(--mb-canvas)"
          strokeWidth="3"
        />
        <circle cx="-189" cy="30" r="7" fill="currentColor" />
      </g>
      {[
        [0, -175],
        [-166, -83],
        [129, 138],
        [189, -58],
        [-127, 144],
        [-193, 25],
        [0, 175],
      ].map(([x, y]) => (
        <use key={x + "-" + y} href="#north" x={x} y={y} />
      ))}
    </svg>
  );
}
