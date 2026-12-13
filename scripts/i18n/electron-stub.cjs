const h = { get: (t, k) => (k === '__esModule' ? false : k === 'default' ? new Proxy(function () {}, h) : new Proxy(function () { return new Proxy({}, h); }, h)), apply: () => new Proxy({}, h) };
module.exports = new Proxy({}, h);
