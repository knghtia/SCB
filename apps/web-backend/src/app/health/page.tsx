async function getHealth() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    const json = await res.json();
    return { ok: res.ok, json };
  } catch (e: any) {
    return { ok: false, json: { error: e?.message || 'Failed to fetch' } };
  }
}

export default async function HealthPage() {
  const result = await getHealth();
  return (
    <div className="stack">
      <h1>Health</h1>
      <div className="card">
        <div className="card-body">
          <pre style={{ margin: 0 }}>{JSON.stringify(result, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
}
