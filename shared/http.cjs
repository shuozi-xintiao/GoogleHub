function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw));
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function postJson(endpoint, body, timeoutMs, headers = {}, signal) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return fetch(endpoint, {
    method: 'POST', redirect: 'error',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

module.exports = { isSafeHttpUrl, postJson };
