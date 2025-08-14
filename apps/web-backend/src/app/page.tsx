export default function Page() {
  return (
    <div className="stack">
      <h1>Backend Utilities</h1>
      <p className="muted">This is the SCB backend app. Use the links below to check API status and docs.</p>

      <div className="card">
        <div className="card-body stack">
          <h3>API Endpoints</h3>
          <ul className="unstyled">
            <li><a href="/api/health" target="_blank" rel="noreferrer">/api/health</a> – health check</li>
            <li><a href="/api/profile" target="_blank" rel="noreferrer">/api/profile</a> – requires auth</li>
            <li><a href="/api/history" target="_blank" rel="noreferrer">/api/history</a> – requires auth</li>
            <li><a href="/api/parcels" target="_blank" rel="noreferrer">/api/parcels</a> – requires auth</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
