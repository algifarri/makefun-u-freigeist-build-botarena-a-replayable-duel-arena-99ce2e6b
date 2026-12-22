// SPDX-License-Identifier: MIT
// The built-in reference bots. Every bot is deterministic: same visible
// state in, same bid out. Zufall-fix draws only from visibleState.random,
// which the engine derives from the duel seed, so its duels replay
// exactly. Taktik ships in two versions so the version-comparison
// screen can diff v1 against v2 on identical opponents and seeds.
import { defineBot, PASS } from "./bot-interface-visible-state.js";

function clampBid(bid, s) {
  if (s.myCapacityLeft < s.orderCapacity) return PASS;
  if (s.priceCeiling <= s.cost) return PASS; // no bid can be valid
  return Math.max(s.cost + 1, Math.min(s.priceCeiling, Math.round(bid)));
}

// Sprint: bids low to win volume early, but skips fat low-ceiling
// orders that would burn capacity it needs later. It often runs dry
// and watches the other bot sweep the tail — that is its lesson.
export const sprintBot = defineBot({
  id: "sprint", name: "Sprint", version: "v1",
  blurb: "Bids low (cost + 45% of margin) to win volume early.",
  decideBid(s) {
    const margin = s.priceCeiling - s.cost;
    if (margin < 2) return PASS;
    if (s.orderCapacity >= 4 && margin < 6) return PASS;
    return clampBid(s.cost + Math.max(1, Math.round(margin * 0.45)), s);
  },
});

// Marge: bids near the ceiling and only plays when the margin is fat.
export const margeBot = defineBot({
  id: "marge", name: "Marge", version: "v1",
  blurb: "Bids ceiling-1 for margin; passes when margin is thin.",
  decideBid(s) {
    if (s.priceCeiling - s.cost < 5) return PASS;
    return clampBid(s.priceCeiling - 1, s);
  },
});

// Taktik v1: adapts to scarcity. Capacity plentiful vs orders left:
// bid 4 under the ceiling to keep winning. Capacity scarce: only 2
// under, demanding more margin for each unit it spends.
export const taktikV1Bot = defineBot({
  id: "taktik-v1", name: "Taktik", version: "v1",
  blurb: "Adapts: bids further under the ceiling when capacity is plentiful.",
  decideBid(s) {
    const margin = s.priceCeiling - s.cost;
    if (margin < 4) return PASS;
    const scarcity = s.myCapacityLeft / Math.max(1, s.ordersLeft);
    return clampBid(s.priceCeiling - (scarcity > 1 ? 4 : 2), s);
  },
});

// Taktik v2: v1 plus efficiency pricing. Small high-ceiling orders
// (best points per capacity) get a keener bid, fat 4-5 unit orders
// need a fat margin, thin orders are playable, and in the last six
// orders it spends down instead of dying with capacity unspent.
export const taktikV2Bot = defineBot({
  id: "taktik-v2", name: "Taktik", version: "v2",
  blurb: "v1 + efficiency pricing; guards fat orders, spends down late.",
  decideBid(s) {
    const margin = s.priceCeiling - s.cost;
    if (margin < 3) return PASS;
    if (s.ordersLeft <= 6) return clampBid(s.priceCeiling - 2, s);
    if (s.orderCapacity >= 4 && margin < 7) return PASS;
    if (s.orderCapacity <= 2 && margin >= 8) return clampBid(s.priceCeiling - 3, s);
    const scarcity = s.myCapacityLeft / Math.max(1, s.ordersLeft);
    return clampBid(s.priceCeiling - (scarcity > 0.9 ? 3 : 2), s);
  },
});

// Zufall-fix: seeded pseudo-random. Passes about one order in eight,
// otherwise bids somewhere in the upper margin, all from the
// deterministic random value the engine supplies.
export const zufallFixBot = defineBot({
  id: "zufall-fix", name: "Zufall-fix", version: "v1",
  blurb: "Seeded pseudo-random bids; same seed, same bids.",
  decideBid(s) {
    const margin = s.priceCeiling - s.cost;
    if (margin < 2 || s.random < 0.12) return PASS;
    return clampBid(s.cost + Math.max(1, Math.floor(margin * (0.35 + 0.6 * s.random))), s);
  },
});

export const REFERENCE_BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];

export function findBotById(id) {
  return REFERENCE_BOTS.find((b) => b.id === id) || REFERENCE_BOTS[0];
}
export function botLabel(bot) { return bot.name + " " + bot.version; }
