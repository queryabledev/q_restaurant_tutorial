import { byId } from '../utils.js';
import * as LogEntryService from '../services/LogEntryService.js';
import { loadTemplate } from '../services/TemplateService.js';

export async function init() {
  const render = await loadTemplate('logs');
  const content = byId('log-content');
  const timestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'medium' });
  let request;

  async function load(index, direction) {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    content.innerHTML = render({ loading: true });
    try {
      const form = new FormData(byId('log-filters'));
      const filters = {};
      for (const key of ['table_name', 'operation']) {
        const values = form.getAll(key);
        if (values.length) filters['in.' + key] = values.join(',');
      }
      const { items, pages } = await LogEntryService.page(index, filters, signal);
      if (signal.aborted) return;
      content.innerHTML = render({
        entries: items.map(item => ({ ...item, time: timestamp.format(new Date(item.creation_date)) })),
        current: index + 1,
        pages,
        previous: index - 1,
        next: index + 1,
        first: index === 0,
        last: index + 1 >= pages
      });
      if (direction) {
        const button = byId(direction);
        (button?.disabled ? content.querySelector('button:enabled') : button)?.focus({ preventScroll: true });
      }
    } catch {
      if (!signal.aborted) content.innerHTML = render({ error: true, index });
    }
  }

  byId('log-filters').onchange = () => load(0);
  content.onclick = event => {
    const button = event.target.closest('button[data-page]');
    if (button) load(Number(button.dataset.page), button.id);
  };
  return () => load(0);
}
