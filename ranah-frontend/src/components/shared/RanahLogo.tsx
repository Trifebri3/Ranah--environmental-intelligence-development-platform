export function RanahLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Top petal (Warm Coral/Amber) */}
      <path d="M20 4C24.5 9 25 14.5 20 19.5C15 14.5 15.5 9 20 4Z" fill="#B96D61" fillOpacity="0.92" />
      {/* Right petal (Sand/Gold) */}
      <path d="M36 20C31 24.5 25.5 25 20.5 20C25.5 15 31 15.5 36 20Z" fill="#D8B98A" fillOpacity="0.95" />
      {/* Bottom petal (Forest/Muted Green) */}
      <path d="M20 36C15.5 31 15 25.5 20 20.5C25 25.5 24.5 31 20 36Z" fill="#5D8A66" fillOpacity="0.92" />
      {/* Left petal (Muted Blue) */}
      <path d="M4 20C9 15.5 14.5 15 19.5 20C14.5 25 9 24.5 4 20Z" fill="#71899B" fillOpacity="0.92" />
      <circle cx="20" cy="20" r="3.2" fill="#F8F7F2" />
    </svg>
  );
}
