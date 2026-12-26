import { routes } from '../const.js';
import { create as post, query, fetchJson } from './HttpService.js';
import { Reservation } from '../model/Reservation.js';

export function forDate(day, signal) {
  return query(routes.reservations, Reservation, { 'obj.date': day }, signal);
}

export function history(guestUuid, signal) {
  return query(routes.report, Reservation, {
    fields: 'date,restauranttable_uuid,active',
    'obj.guest_uuid': guestUuid,
    orderBy: 'date desc'
  }, signal);
}

export function create({ date, restauranttable_uuid, guest_uuid }) {
  return post(routes.reservations, new Reservation({ date, restauranttable_uuid, guest_uuid }));
}

export async function byTable(day, signal) {
  const bookings = await forDate(day, signal);
  return new Map(bookings.map(booking => [booking.restauranttable_uuid, booking]));
}

export function get(uuid, signal) {
  return fetchJson(`${routes.reservations}/${uuid}`, Reservation, { signal });
}

export function changeDate(booking, date) {
  return fetchJson(`${routes.reservations}/${booking.uuid}`, Reservation, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...booking, date })
  });
}

export function cancel(uuid) {
  return fetchJson(`${routes.reservations}/${uuid}`, Reservation, { method: 'DELETE' });
}
