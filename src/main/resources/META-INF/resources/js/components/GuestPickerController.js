import { byId } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as GuestService from '../services/GuestService.js';

export async function init(onSelect) {
  const render = await loadTemplate('guest-picker');
  const dialog = byId('guest-picker');
  const search = dialog.querySelector('.guest-search');
  const results = byId('picker-results');
  let guests = [];
  let request;
  let timer;

  function cancel() {
    clearTimeout(timer);
    request?.abort();
  }

  async function load() {
    cancel();
    request = new AbortController();
    const { signal } = request;
    results.innerHTML = render({ loading: true });
    try {
      const records = await GuestService.list({
        fields: 'uuid,name,surname,telephone',
        surname: search.elements.surname.value.trim(),
        telephone: search.elements.telephone.value.trim()
      }, signal);
      if (signal.aborted) return;
      guests = records;
      results.innerHTML = render({ guests });
      results.scrollTop = 0;
    } catch {
      if (!signal.aborted) results.innerHTML = render({ error: true });
    }
  }

  search.oninput = () => {
    cancel();
    results.innerHTML = render({ loading: true });
    timer = setTimeout(load, 250);
  };
  search.onsubmit = event => {
    event.preventDefault();
    load();
  };
  search.onreset = () => {
    cancel();
    timer = setTimeout(load, 0);
  };
  results.onclick = event => {
    const row = event.target.closest('tr[data-index]');
    if (!row) return;
    onSelect(guests[row.dataset.index]);
    dialog.close();
  };
  dialog.onclose = () => {
    cancel();
    results.replaceChildren();
    guests = [];
  };

  return () => {
    search.reset();
    dialog.showModal();
  };
}
