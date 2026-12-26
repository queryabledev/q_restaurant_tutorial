import { byId, formatDate } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as RestaurantTableService from '../services/RestaurantTableService.js';
import * as ReservationService from '../services/ReservationService.js';

export async function init(updateBooking, showDetails) {
  const renderTables = await loadTemplate('tables');
  const panel = byId('table-panel');
  let request;
  let rows = [];
  panel.addEventListener('click', event => {
    const button = event.target.closest('button[data-table]');
    if (!button) return;
    const table = rows.find(row => row.uuid === button.dataset.table);
    if (table?.reservation) showDetails(table);
  });

  return async date => {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const year = date.getFullYear();
    const selection = {
      weekday: formatDate(date, { weekday: 'long' }),
      date: `${mm}-${dd}-${year}`
    };
    const day = `${year}-${mm}-${dd}`;
    updateBooking(date, day, { loading: true });
    panel.innerHTML = renderTables({ ...selection, loading: true });
    try {
      const tables = await loadTables(day, signal);
      if (signal.aborted) return;
      rows = tables;
      const available = tables.filter(table => !table.reservation);
      updateBooking(date, day, { available });
      const reservedCount = tables.length - available.length;
      panel.innerHTML = renderTables({ ...selection, tables, reservedCount });
    } catch {
      if (signal.aborted) return;
      updateBooking(date, day, { error: true });
      panel.innerHTML = renderTables({ ...selection, error: true });
    }
  };
}

async function loadTables(day, signal) {
  const [tables, reserved] = await Promise.all([
    RestaurantTableService.list(),
    ReservationService.byTable(day, signal)
  ]);
  return tables.map(table => {
    const pairs = Math.min(4, Math.ceil(table.seats_number / 2));
    return {
      ...table,
      pairs: Array(pairs).fill(true),
      width: 16 * pairs + 10,
      reservation: reserved.get(table.uuid)
    };
  });
}
