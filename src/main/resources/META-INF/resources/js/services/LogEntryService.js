import { routes } from '../const.js';
import { query, queryPage } from './HttpService.js';
import { LogEntry } from '../model/LogEntry.js';

export function list(filters = {}, signal) {
  return query(routes.logs, LogEntry, filters, signal);
}

const pageSize = 10;

export async function page(index, filters, signal) {
  const { items, total } = await queryPage(routes.logs, LogEntry, {
    ...filters,
    startRow: index * pageSize,
    pageSize,
    orderBy: 'creation_date desc,uuid desc'
  }, signal);
  return { items, pages: Math.ceil(total / pageSize) };
}
