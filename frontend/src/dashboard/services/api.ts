export interface ApiHealth {
  ok: boolean;
  service: string;
  database: {
    provider: string;
    orm: string;
    configured: boolean;
    mode: string;
  };
}

/**
 * Checks whether the local Node/Express backend is reachable and whether
 * DATABASE_URL is configured in backend/.env. Never throws on offline demo mode.
 */
export async function checkApiHealth(): Promise<ApiHealth | null> {
  try {
    const res = await fetch('/api/health', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    return (await res.json()) as ApiHealth;
  } catch {
    return null;
  }
}
