export function PaperAliveLogo({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`.trim()}
    >
      <rect width="64" height="64" rx="14" fill="#FAF9F6" />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="13"
        stroke="#E7E3DA"
        strokeWidth="1.5"
      />
      <rect
        x="14"
        y="10"
        width="36"
        height="44"
        rx="5"
        stroke="#18181B"
        strokeWidth="3.6"
      />
      <path
        d="M21 36C21 29.9 25.9 25 32 25C38.1 25 43 29.9 43 36H21Z"
        fill="#0F766E"
      />
      <line
        x1="14"
        y1="36"
        x2="50"
        y2="36"
        stroke="#18181B"
        strokeWidth="3.2"
      />
      <line
        x1="22"
        y1="43"
        x2="42"
        y2="43"
        stroke="#0F766E"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.8"
      />
      <line
        x1="27"
        y1="49"
        x2="37"
        y2="49"
        stroke="#0F766E"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <line
        x1="32"
        y1="17"
        x2="32"
        y2="20.5"
        stroke="#0F766E"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <line
        x1="21.5"
        y1="21"
        x2="23.8"
        y2="23.3"
        stroke="#0F766E"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="42.5"
        y1="21"
        x2="40.2"
        y2="23.3"
        stroke="#0F766E"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
