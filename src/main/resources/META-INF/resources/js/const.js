// Override with createRoutes('localhost:8080') or an absolute API URL.
export function createRoutes(host = window.location.host) {
  const origin = host.includes('://') ? host : `${window.location.protocol}//${host}`;
  const base = origin.replace(/\/$/, '');
  const api = `${base}/api`;
  return {
    tables: `${api}/restaurant_tables`,
    reservations: `${api}/reservations`,
    guests: `${api}/guests`,
    report: `${api}/reservation_report`,
    tableStats: `${api}/restaurant_statistics`,
    guestStats: `${api}/guest_statistics`,
    logs: `${api}/logs`
  };
}

const configResponse = await fetch(new URL('../frontend-config', import.meta.url));
if (!configResponse.ok) {
  throw new Error(`Could not load frontend configuration (HTTP ${configResponse.status})`);
}
const { apiHost } = await configResponse.json();
export const routes = createRoutes(apiHost || undefined);
export const templateUrl = name => new URL(`../templates/${name}.hbs`, import.meta.url);
