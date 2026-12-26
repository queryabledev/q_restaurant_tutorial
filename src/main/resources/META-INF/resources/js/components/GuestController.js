import { byId } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as GuestService from '../services/GuestService.js';

export async function init(showHistory) {
  const renderGuests = await loadTemplate('guests');
  const panel = byId('guest-results');
  const search = byId('guest-search');
  let initial = '';
  let timer;
  const alphabet = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  let guests = [];
  let request;

  async function loadGuests() {
    clearTimeout(timer);
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const letters = alphabet.map(letter => ({ letter, active: letter === initial }));
    const render = state => {
      const restoreFocus = panel.contains(document.activeElement);
      panel.innerHTML = renderGuests({ initial, letters, ...state });
      if (restoreFocus) panel.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    };

    render({ loading: true });
    try {
      const records = await GuestService.list({
        initial,
        term: search.elements.term.value.trim(),
        presence: search.elements.presence.value,
        surname: search.elements.surname.value.trim(),
        telephone: search.elements.telephone.value.trim()
      }, signal);
      if (signal.aborted) return;
      guests = records;
      render({ guests });
    } catch {
      if (!signal.aborted) render({ error: true });
    }
  }

  search.oninput = () => {
    request?.abort();
    clearTimeout(timer);
    timer = setTimeout(loadGuests, 250);
  };
  search.onsubmit = event => {
    event.preventDefault();
    loadGuests();
  };
  search.onreset = () => {
    initial = '';
    clearTimeout(timer);
    timer = setTimeout(loadGuests, 0);
  };

  panel.onclick = event => {
    const guest = event.target.closest('button[data-guest]');
    if (guest) return showHistory(guests[guest.dataset.guest]);
    const button = event.target.closest('button[data-initial]');
    if (!button) return;
    initial = button.dataset.initial;
    loadGuests();
  };
  return loadGuests;
}
