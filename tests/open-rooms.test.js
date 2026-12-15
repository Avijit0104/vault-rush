/* "Let anyone join": the host's switch and the `open` list in /live (server/hub.js, no network, no dependencies). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub } = require('../server/hub.js');
const CONFIG = require('../public/shared/config.js');

// the rooms wait 30 s / 2 min for phones to come back; don't let those timers hold the test process open
const realSetTimeout = global.setTimeout;
global.setTimeout = (fn, ms, ...a) => { const t = realSetTimeout(fn, ms, ...a); if (ms >= 1000 && t.unref) t.unref(); return t; };

const tick = () => new Promise((r) => setImmediate(() => setTimeout(r, 5))); // after the room's setImmediate broadcast
function phone(hub) {
  const s = { data: {}, sent: [], emit(t, d) { this.sent.push([t, d]); if (t === 'state') this.view = d; if (t === 'joined') this.joined = d; }, disconnect() {} };
  hub.connection(s);
  return s;
}

test('open rooms: off by default, host only, listed while waiting with a free seat', async () => {
  const hub = createHub();
  const host = phone(hub), guest = phone(hub);
  hub.message(host, 'create', { name: '  <b>Riya</b> the very long-named host' });
  const code = host.joined.code;
  hub.message(guest, 'join', { code, name: 'Sam' });
  await tick();
  assert.equal(host.view.open, false);
  assert.deepEqual(hub.live().open, []);
  assert.equal(hub.live().rooms, 1);
  assert.equal(hub.live().players, 2);

  hub.message(guest, 'setOpen', true); // not the host: ignored
  await tick();
  assert.equal(host.view.open, false);
  hub.message(host, 'setOpen', 'yes'); // only a real true turns it on
  await tick();
  assert.equal(host.view.open, false);

  hub.message(host, 'setOpen', true);
  await tick();
  assert.equal(host.view.open, true);
  assert.equal(guest.view.open, true); // everyone sees it
  hub.message(host, 'addBot');
  await tick();
  const [entry] = hub.live().open;
  assert.equal(entry.room, code);
  assert.match(entry.room, /^[A-Z]{4}$/);
  assert.equal(entry.players, 2); // bots don't count
  assert.equal(entry.max, CONFIG.MAX_PLAYERS);
  assert.ok(entry.host.length <= 16 && !/[<>]/.test(entry.host));
  assert.equal(entry.host, 'bRiya/b'); // names are cut to 14 by the room, tags' brackets removed
  assert.deepEqual(Object.keys(entry).sort(), ['host', 'max', 'players', 'room']);

  hub.message(host, 'setOpen', false);
  await tick();
  assert.deepEqual(hub.live().open, []);
  hub.message(host, 'setOpen', true);
  await tick();
  assert.equal(hub.live().open.length, 1);

  // nobody connected any more → not listed
  hub.message(host, 'leave');
  hub.message(guest, 'leave');
  await tick();
  assert.deepEqual(hub.live().open, []);

  // a game that has started is not listed, but the flag itself stays as it was
  const h2 = phone(hub);
  hub.message(h2, 'create', { name: '' });
  hub.message(h2, 'setOpen', true);
  await tick();
  assert.equal(hub.live().open[0].host, 'Player');
  hub.message(h2, 'start');
  await tick();
  assert.deepEqual(hub.live().open, []);
  assert.equal(h2.view.open, true);
  assert.deepEqual(Object.keys(hub.live()).sort(), ['open', 'players', 'rooms']);
});

test('open rooms: full rooms are not listed; host change keeps the setting; at most 8, newest first', async () => {
  const hub = createHub();
  const phones = Array.from({ length: CONFIG.MAX_PLAYERS }, () => phone(hub));
  hub.message(phones[0], 'create', { name: 'Ana' });
  const code = phones[0].joined.code;
  hub.message(phones[0], 'setOpen', true);
  for (const p of phones.slice(1, -1)) hub.message(p, 'join', { code, name: 'P' });
  await tick();
  assert.equal(hub.live().open.length, 1);
  hub.message(phones.at(-1), 'join', { code, name: 'Last' });
  await tick();
  assert.deepEqual(hub.live().open, [], 'full room');

  // host leaves: the next player becomes host, the switch stays on
  hub.message(phones[0], 'leave');
  await tick();
  const v = phones[1].view;
  assert.notEqual(v.hostId, phones[0].joined.playerId);
  assert.equal(v.open, true);
  const newHost = phones.find((p) => p.joined && p.joined.playerId === v.hostId);
  hub.message(newHost, 'setOpen', false);
  await tick();
  assert.equal(phones[1].view.open, false, 'new host controls it');

  const extra = [];
  for (let i = 0; i < 10; i++) {
    const p = phone(hub);
    hub.message(p, 'create', { name: 'H' + i });
    hub.message(p, 'setOpen', true);
    extra.push(p);
    await tick();
  }
  const open = hub.live().open;
  assert.equal(open.length, 8);
  assert.equal(open[0].room, extra[9].joined.code, 'newest first');
  assert.equal(open[7].room, extra[2].joined.code);
});
