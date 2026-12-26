import { routes } from '../const.js';
import { query } from './HttpService.js';
import { RestaurantTable } from '../model/RestaurantTable.js';

// Shared across the page, independent of individual calendar and dialog requests.
let tableList;

export function list() {
  tableList ??= query(routes.tables, RestaurantTable, { orderBy: 'name asc' }).catch(error => {
    tableList = undefined;
    throw error;
  });
  return tableList;
}

export function available(date, num, signal) {
  return query(routes.tables, RestaurantTable, { mode: 'check_availability', num, date }, signal);
}
