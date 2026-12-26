import * as GuestService from '../services/GuestService.js';
import * as GuestPickerController from './GuestPickerController.js';
import { byId, formatDate } from '../utils.js';
import { loadTemplate } from '../services/TemplateService.js';
import * as ReservationService from '../services/ReservationService.js';

export async function init(refreshTables) {
  const renderAvailability = await loadTemplate('availability');
  const form = byId('booking-form');
  const submit = form.querySelector('button[type="submit"]');
  const status = byId('booking-status');
  const fields = byId('new-guest');
  const clearGuest = byId('clear-guest');
  let selected;

  function selectGuest(guest) {
    form.elements.guest_uuid.value = guest?.uuid ?? '';
    fields.hidden = fields.disabled = Boolean(guest);
    clearGuest.hidden = !guest;
    byId('selected-guest').textContent = guest
      ? [guest.name + ' ' + guest.surname, guest.telephone].filter(Boolean).join(' · ')
      : '';
    status.textContent = '';
  }

  byId('find-guest').onclick = await GuestPickerController.init(selectGuest);
  clearGuest.onclick = () => {
    selectGuest(null);
    form.elements.name.focus();
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    submit.disabled = true;
    byId('calendar').inert = true;
    form.inert = true;
    status.textContent = 'Saving…';
    try {
      if (!data.guest_uuid) {
        const guest = await GuestService.create(data);
        selectGuest(guest);
        data.guest_uuid = guest.uuid;
        status.textContent = 'Guest saved. Reserving table…';
      }
      await ReservationService.create(data);
      form.reset();
      selectGuest(null);
      status.textContent = 'Reservation confirmed for ' + formatDate(selected, { dateStyle: 'medium' }) + '.';
    } catch (error) {
      if (!data.guest_uuid) {
        status.textContent = 'Guest creation could not be confirmed. Check existing guests before retrying.';
      } else if (error.status === 409) {
        status.textContent = 'Table already booked. Choose another table.';
      } else if (error.status) {
        status.textContent = 'Reservation failed. Check your details and try again.';
      } else {
        status.textContent = 'Unable to confirm the reservation. Check availability before retrying.';
      }
    } finally {
      form.inert = false;
      byId('calendar').inert = false;
      refreshTables(selected);
    }
  };

  return (date, day, state) => {
    if (selected?.getTime() !== date.getTime()) status.textContent = '';
    selected = date;
    byId('availability').innerHTML = renderAvailability({ day, ...state });
    submit.disabled = !state.available?.length;
  };
}
