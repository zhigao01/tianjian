export function TianjianMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="#0E1113" />
      <circle cx="32" cy="32" r="20" fill="#1a4550" opacity="0.9" />
      <circle cx="32" cy="32" r="22" fill="none" stroke="#8CD8C1" strokeWidth="2.2" />
      <path d="M36.6 10.6 A22 22 0 0 1 52.9 24.6" fill="none" stroke="#F4FFFB" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="32" cy="32" r="15.8" fill="none" stroke="#F4FFFB" strokeWidth="0.8" opacity="0.84" />
      <circle cx="32" cy="32" r="10.6" fill="none" stroke="#8CD8C1" strokeWidth="1.5" />
      <path d="M32 8.2v2.6M32 53.2v2.6M8.2 32h2.6M53.2 32h2.6" stroke="#8CD8C1" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="32" cy="32" rx="7.5" ry="3.4" fill="none" stroke="#F4FFFB" strokeWidth="1.2" />
      <path d="M32 27.6 L36.4 32 L32 36.4 L27.6 32 Z" fill="#8CD8C1" />
      <circle cx="32" cy="32" r="1.35" fill="#F4FFFB" />
    </svg>
  )
}
