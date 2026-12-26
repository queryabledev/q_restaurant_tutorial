import { byId, formatDate } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as ReservationService from '../services/ReservationService.js';
import * as RestaurantTableService from '../services/RestaurantTableService.js';

export async function init() {
  const renderHistory = await loadTemplate('guest-history');
  const dialog = byId('guest-history');
  const content = byId('history-content');
  let request;
  dialog.onclose = () => {
    request?.abort();
    content.replaceChildren();
  };

  return async guest => {
    request = new AbortController();
    const { signal } = request;
    content.innerHTML = renderHistory({ guest, loading: true });
    dialog.showModal();
    try {
      const [rows, tables] = await Promise.all([
        ReservationService.history(guest.uuid, signal),
        RestaurantTableService.list()
      ]);
      if (signal.aborted) return;
      const names = new Map(tables.map(table => [table.uuid, table.name]));
      const reservations = rows.map(row => ({
        active: row.active,
        date: formatDate(new Date(row.date + 'T00:00:00'), { dateStyle: 'medium' }),
        table: names.get(row.restauranttable_uuid) ?? '—'
      }));
      content.innerHTML = renderHistory({ guest, reservations });
    } catch {
      if (!signal.aborted) content.innerHTML = renderHistory({ guest, error: true });
    }
  };
}
