/** SpendLeak mark — sky→indigo droplet with mint strike (LinkedIn brand) */
export function SpendLeakLogo({ size = 36 }: { size?: number }) {
  const gid = `sl-drop-${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <defs>
        <linearGradient id={gid} x1="32" y1="4" x2="32" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DD3FC" />
          <stop offset="0.55" stopColor="#5B7CF0" />
          <stop offset="1" stopColor="#3A2F8F" />
        </linearGradient>
        <clipPath id={`${gid}-clip`}>
          <path d="M32 5C32 5 14 27.5 14 41.2C14 51.4 22.05 59.5 32 59.5C41.95 59.5 50 51.4 50 41.2C50 27.5 32 5 32 5Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${gid}-clip)`}>
        <path
          d="M32 5C32 5 14 27.5 14 41.2C14 51.4 22.05 59.5 32 59.5C41.95 59.5 50 51.4 50 41.2C50 27.5 32 5 32 5Z"
          fill={`url(#${gid})`}
        />
        {/* lower band — sky blue under the mint strike */}
        <rect x="12" y="40" width="40" height="22" fill="#5EB8F5" />
        {/* mint strike */}
        <rect x="12" y="36.5" width="40" height="4.5" fill="#3DFF9A" />
      </g>
    </svg>
  );
}
