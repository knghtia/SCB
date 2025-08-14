export default function Logo() {
  return (
    <a href="/" className="brand" aria-label="Smart Courier Box home">
      <span className="sr-only">Smart Courier Box</span>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" rx="3" ry="3" stroke="currentColor" opacity="0.9"/>
        <path d="M3 9h18" stroke="currentColor" opacity="0.6"/>
        <circle cx="17.5" cy="15" r="1.1" fill="#10b981" />
      </svg>
    </a>
  );
}
