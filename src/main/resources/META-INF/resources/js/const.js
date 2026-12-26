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

export const routes = createRoutes();
export const templateUrl = name => new URL(`../templates/${name}.hbs`, import.meta.url);
