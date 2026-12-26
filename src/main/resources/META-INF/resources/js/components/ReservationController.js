import { byId, formatDate } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as GuestService from '../services/GuestService.js';
import * as ReservationService from '../services/ReservationService.js';

export async function init(refresh) {
  const render = await loadTemplate('reservation-details');
  const dialog = byId('reservation-details');
  const content = byId('details-content');
  let request;
  let booking;
  let saving = false;

  dialog.oncancel = event => {
    if (saving) event.preventDefault();
  };
  dialog.onclose = () => {
    request?.abort();
    content.replaceChildren();
  };

  content.onsubmit = async event => {
    event.preventDefault();
    const form = event.target;
    const cancel = event.submitter?.value === 'cancel';
    if (saving || (cancel && !window.confirm('Cancel this reservation?'))) return;
    saving = true;
    const close = dialog.querySelector('.heading button');
    close.disabled = form.querySelector('fieldset').disabled = true;
    try {
      if (cancel) await ReservationService.cancel(booking.uuid);
      else await ReservationService.changeDate(booking, form.elements.day.value);
      dialog.close();
      refresh();
    } catch (error) {
      form.querySelector('output').textContent = error.status === 409
        ? 'This date is unavailable or the reservation has been cancelled.'
        : 'Could not change the reservation.';
    } finally {
      saving = false;
      close.disabled = form.querySelector('fieldset').disabled = false;
    }
  };

  return async ({ name, seats_number, reservation }) => {
    request = new AbortController();
    const { signal } = request;
    content.innerHTML = render({ loading: true });
    dialog.showModal();
    try {
      const current = await ReservationService.get(reservation.uuid, signal);
      const guests = await GuestService.byId(current.guest_uuid, signal);
      if (signal.aborted) return;
      booking = current;
      content.innerHTML = render({
        name, seats_number, guests, booking,
        date: formatDate(new Date(booking.date + 'T00:00:00'), { dateStyle: 'full' }),
        created: new Date(booking.creation_date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
      });
    } catch {
      if (!signal.aborted) content.innerHTML = render({ error: true });
    }
  };
}
