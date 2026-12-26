import { record } from './InspectorService.js';

async function request(url, options = {}) {
  const start = performance.now();
  const entry = { url, method: options.method ?? 'GET', body: options.body, status: 'Offline' };
  try {
    const response = await fetch(url, options);
    entry.status = response.status;
    for (const header of ['listSize', 'pageSize', 'startRow']) {
      entry[header] = response.headers.get(header) ?? '—';
    }
    const text = await response.text();
    entry.response = text.slice(0, 50000);
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status} ${response.statusText}`);
      error.status = response.status;
      throw error;
    }
    return { data: text ? JSON.parse(text) : null, total: Number(entry.listSize) };
  } finally {
    entry.duration = Math.round(performance.now() - start);
    if (!options.signal?.aborted) record(entry);
  }
}

export async function fetchJson(url, Model, options = {}) {
  const { data } = await request(url, options);
  if (Array.isArray(data)) return data.map(item => new Model(item));
  return data === null ? null : new Model(data);
}

export function query(route, Model, filters, signal) {
  const params = new URLSearchParams({ pageSize: 0, ...filters });
  return fetchJson(`${route}?${params}`, Model, { signal });
}

export async function queryPage(route, Model, params, signal) {
  const { data, total } = await request(`${route}?${new URLSearchParams(params)}`, { signal });
  return { items: data.map(row => new Model(row)), total };
}

export function create(route, entity) {
  return fetchJson(route, entity.constructor, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entity)
  });
}
