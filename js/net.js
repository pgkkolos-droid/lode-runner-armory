// js/net.js — клиент онлайн-дуэли на время: комнаты по коду, релей server/relay.mjs
(function (root) {
  'use strict';

  // Если игра открыта по http(s) — релей на том же адресе (телефон в Wi-Fi: http://<ip>:8787).
  // Если открыта как файл (file://) — локальный релей на 127.0.0.1:8787.
  var BASE = (location.protocol === 'http:' || location.protocol === 'https:')
    ? location.origin
    : 'http://127.0.0.1:8787';

  function post(path, body) {
    return fetch(BASE + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); });
  }
  function get(path) {
    return fetch(BASE + path).then(function (r) { return r.json(); });
  }

  root.LRNet = {
    base: BASE,
    create: function (arena) { return post('/api/room', { arena: arena }); },
    join: function (code) { return post('/api/room/' + code + '/join', {}); },
    sendResult: function (code, frames) { return post('/api/room/' + code + '/result', { time: frames }); },
    poll: function (code) { return get('/api/room/' + code); },
    health: function () { return get('/api/health'); }
  };
})(window);
