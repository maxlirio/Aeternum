import { runLine, PERIOD } from '../gen/work-decks.js';
import { ITEMS, massOf } from '../gen/items.js';
import { carryLimit, giveItem } from './processes/use.js';

// Three slots. Older surplus goes to fleet stores. Save the last serial taken,
// not a per-frame stock tick or a timer reset on every boarding.
export function manifest(deck, time, player, ship) {
  const line = runLine(deck, time),
    spec = deck.spec,
    item = ITEMS[spec.product];
  const record = player.deckOrders?.[deck.model];
  const stock = Math.min(3, Math.max(0, line.completed - (record?.issued ?? line.completed - 3)));
  const rush = ship.phase === 'there' || ship.mode === 'unload' || ship.away;
  const pay = (rush ? 36 : 24) + Math.round(item.kg * 3);
  const price = Math.max(1, Math.ceil(item.value * (ship.mode === 'load' ? 0.65 : 0.85)));
  const ready = Math.ceil((21.5 - line.t + PERIOD) % PERIOD);
  return { line, stock, item, price, pay, ready, order: record?.order, delivered: record?.delivered || 0 };
}

// Only called while walking on the right floor. Don't reach through a wall
// or catch interactions in the doorway just outside receiving.
export function deskAction(D, state, x, z) {
  const { desk, room } = D,
    { order, item, pay, ready, price, stock } = state;
  if ((x - D.door.x) * desk.dir > 0.35 && Math.abs(x - desk.x) < 1.76 && z < desk.z + 0.05 && z > desk.z - 2.33)
    return order
      ? { type: 'deliver', label: 'Hand over ' + item.name + ' · +' + order.pay + ' cr' }
      : { type: 'info', label: room.label + ' · Receiving' };
  if (x < D.x + 1.1 || x > D.x + 3.8) return;
  const l = z - D.z;
  if (l > 0.55 && l < 3.2)
    return {
      type: 'buy',
      label: stock
        ? 'Buy ' + item.name + ' · ' + price + ' cr · ' + stock + ' ready'
        : 'Next ' + item.name + ' in ' + ready + ' s',
    };
  if (l > 7.46 && l < 10.16)
    return order
      ? { type: 'return', label: 'Return sealed case · cancel delivery' }
      : {
          type: 'take',
          label: stock
            ? 'Deliver ' + item.name + ' to ' + room.label + ' · ' + pay + ' cr'
            : 'Next case in ' + ready + ' s',
        };
}

export function transact(D, state, player, action) {
  const { order, item, price, pay, stock, line } = state,
    destination = D.room.label;
  const orders = (player.deckOrders ??= {}),
    record = (orders[D.model] ??= {});
  if (action === 'info')
    return (
      'We take ' +
      item.name.toLowerCase() +
      ' shipments. Pick up a sealed case at ' +
      D.spec.title +
      ', just inside the main passage.'
    );
  if (action === 'deliver' || action === 'return') {
    if (!order || record.order !== order) return 'No consignment outstanding.';
    delete record.order;
    if (action === 'return') return 'Case returned to ship stores.';
    player.credits = (player.credits || 0) + order.pay;
    record.delivered = (record.delivered || 0) + 1;
    return destination + ' signed for shipment ' + order.id + '. Earned ' + order.pay + ' cr.';
  }
  if (!stock || line.completed - stock + 1 <= (record.issued ?? -Infinity)) return 'Waiting for the next batch.';
  if (action === 'buy') {
    if ((player.credits || 0) < price) return 'You need ' + price + ' cr.';
    if (massOf(player.inventory || []) + item.kg > carryLimit(player) + 1e-9) return 'Too heavy to carry.';
    player.credits -= price;
    giveItem(player, D.spec.product);
  } else if (action !== 'take' || record.order) return 'A case is already out for delivery.';
  record.issued = line.completed - stock + 1;
  if (action === 'buy') return item.name + ' added to your pack. Paid ' + price + ' cr.';
  record.order = { id: record.issued, pay };
  return (
    'Sealed case collected. Take it to ' +
    destination +
    ', ' +
    Math.round(D.door.z - D.z - 8.57) +
    ' m down the passage on the ' +
    (D.desk.dir > 0 ? 'left' : 'right') +
    '.'
  );
}
