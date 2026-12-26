import { byId } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as ReportService from '../services/ReportService.js';
import * as RestaurantTableService from '../services/RestaurantTableService.js';

export async function initReservations(showDetails) {
  const [render, options] = await Promise.all([loadTemplate('report'), loadTemplate('report-tables')]);
  const tables = await RestaurantTableService.list();
  byId('report-tables').innerHTML = options({ tables });
  return setup('report', ReportService.reservations, render, reservation => {
    const table = tables.find(t => t.uuid === reservation.restauranttable_uuid);
    showDetails({ ...table, reservation });
  });
}

export async function initStatistics() {
  return setup('stats', ReportService.statistics, await loadTemplate('report'));
}

function setup(prefix, query, render, onSelect) {
  const form = byId(prefix + '-filters');
  const panel = byId(prefix + '-results');
  let filters;
  let request;
  let index = 0;
  let rows = [];
  async function load(page) {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const pageSize = 10;
    panel.innerHTML = render({ loading: true });
    try {
      const { items, total } = await query(filters, { startRow: page * pageSize, pageSize }, signal);
      if (signal.aborted) return;
      const pages = Math.ceil(total / pageSize);
      if (page && page >= pages) return load(Math.max(0, pages - 1));
      index = page;
      rows = items;
      panel.innerHTML = render({
        items, total, pages, current: page + 1, first: page === 0, last: page + 1 >= pages,
        bookings: prefix === 'report', guestStats: filters.group === 'guests'
      });
    } catch {
      if (!signal.aborted) panel.innerHTML = render({ error: 'Could not load results. Try again.' });
    }
  }
  panel.onclick = event => {
    const { step, id } = event.target.dataset;
    if (step) load(index + Number(step));
    if (id) {
      const reservation = rows.find(row => row.uuid === id);
      onSelect(reservation);
    }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (values.from && values.to && values.from > values.to) {
      request?.abort();
      panel.innerHTML = render({ error: 'From must not be later than To.' });
      return;
    }
    filters = values;
    load(0);
  };
  return () => filters ? load(index) : form.requestSubmit();
}
