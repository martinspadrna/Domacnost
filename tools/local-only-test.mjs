// Test process safeguard: synthetic fixtures must never leave the local host.
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
const allowed = host => ['127.0.0.1', '::1', 'localhost'].includes(String(host));
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const inputArgs = Array.isArray(args[0]) ? args[0] : args;
  const first = inputArgs[0];
  const options = typeof first === 'object' ? first : null;
  const host = options ? (options.host || options.hostname || 'localhost') : typeof inputArgs[1] === 'string' ? inputArgs[1] : 'localhost';
  if (!allowed(host)) throw new Error('Tests block non-local network connections');
  return originalConnect.apply(this, args);
};
const originalFetch = globalThis.fetch;
globalThis.fetch = function (input, ...args) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!allowed(url.hostname)) return Promise.reject(new Error('Tests block non-local fetch'));
  return originalFetch.call(this, input, ...args);
};
syncBuiltinESMExports();
