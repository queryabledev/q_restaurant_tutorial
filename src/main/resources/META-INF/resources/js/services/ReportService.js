import { routes } from '../const.js';
import { queryPage } from './HttpService.js';
import { ReservationReport } from '../model/ReservationReport.js';
import { GuestStatistics, RestaurantStatistics } from '../model/Statistics.js';

export function reservations({ from, to, table, status, order }, page, signal) {
  const params = { ...page, orderBy: `date ${order},uuid asc` };
  if (from && to) params['erange.date'] = [from, to].join(',');
  else if (from) params['gte.date'] = from;
  else if (to) params['lte.date'] = to;
  if (table) params['obj.restauranttable_uuid'] = table;
  if (status) params['obj.active'] = status;
  return queryPage(routes.report, ReservationReport, params, signal);
}

export function statistics({ group, minimum }, page, signal) {
  const params = { ...page, 'gte.reservations_count': minimum };
  return group === 'guests'
    ? queryPage(routes.guestStats, GuestStatistics, params, signal)
    : queryPage(routes.tableStats, RestaurantStatistics, params, signal);
}
