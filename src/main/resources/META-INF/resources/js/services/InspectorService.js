// Memory only. Never copy cookies, authorization headers or credentials.
const entries = [];
export function record(entry) {
  entries.unshift(entry);
  if (entries.length > 30) entries.pop();
}

export function recent() {
  return entries.slice();
}

export function clear() {
  entries.length = 0;
}

function quote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

export function curl({ method, url, body }) {
  const payload = body ? " -H 'Content-Type: application/json' --data " + quote(body) : '';
  return 'curl -i -X ' + method + ' ' + quote(url) + payload;
}
