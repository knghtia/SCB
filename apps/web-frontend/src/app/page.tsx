export default function HomePage() {
  return (
    <div className="hero">
      <section className="card">
        <div className="card-body">
          <h1 className="mb-4">Smart Courier Box</h1>
          <p className="muted">Next.js frontend placeholder. Migrate pages from public/*.html here.</p>
        </div>
      </section>

      <section className="card">
        <div className="card-body">
          <h3 className="mb-4">Pages</h3>
          <ul className="unstyled">
            <li><a href="/auth">/auth</a></li>
            <li><a href="/profile">/profile</a></li>
            <li><a href="/history">/history</a></li>
            <li><a href="/qr">/qr</a></li>
            <li><a href="/p">/p</a></li>
          </ul>
        </div>
      </section>
    </div>
  );
}
