export default function Logo() {
  return (
    <a href="/" className="brand" aria-label="Smart Courier Box home">
      <span className="sr-only">Smart Courier Box</span>
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 4l6 3v6l-6 3-6-3V7l6-3z" stroke="currentColor" opacity="0.9"/>
        <path d="M9.5 10.5l3 2.5 3-2.5" stroke="currentColor" opacity="0.6" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="9.5" cy="10.5" r="1.2" fill="#10b981"/>
        <circle cx="12.5" cy="13" r="1.2" fill="#10b981"/>
        <circle cx="15.5" cy="10.5" r="1.2" fill="#10b981"/>
      </svg>
    </a>
  );
}
