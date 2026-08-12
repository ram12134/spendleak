/** SpendLeak mark: periwinkle droplet + mint band */
export function SpendLeakLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      {/* Droplet */}
      <path
        d="M32 4C32 4 12 28 12 42.5C12 53.27 20.95 62 32 62C43.05 62 52 53.27 52 42.5C52 28 32 4 32 4Z"
        fill="#A8B6F5"
      />
      {/* Mint band with dark stroke */}
      <rect
        x="10"
        y="30"
        width="44"
        height="12"
        rx="6"
        fill="#4ADE80"
        stroke="#0B0F14"
        strokeWidth="4"
      />
    </svg>
  );
}
