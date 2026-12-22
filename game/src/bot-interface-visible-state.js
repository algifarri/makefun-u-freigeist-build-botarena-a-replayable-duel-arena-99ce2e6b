// SPDX-License-Identifier: MIT
// Bot interface: a bot is a plain object whose decideBid(visibleState)
// returns one hidden integer bid, or null to pass. The engine hands it
// ONLY what the brief allows a bot to see: the order size, the price
// ceiling, its own remaining capacity and score, how many orders are
// left, its seat, and a deterministic random value in [0,1) derived
// from the duel seed (so seeded bots stay replayable). It never sees
// the opponent's bid, capacity or score before bidding.

export function makeVisibleStateForBot(fields) {
  return Object.freeze({
    orderIndex: fields.orderIndex,          // 0..29 within this playing
    ordersLeft: fields.ordersLeft,          // including the current order
    orderCapacity: fields.orderCapacity,    // 1..5 capacity units needed
    priceCeiling: fields.priceCeiling,      // 8..28 points, max valid bid
    cost: fields.cost,                      // 3 points per capacity unit
    myCapacityLeft: fields.myCapacityLeft,  // starts at 24 each playing
    myScore: fields.myScore,
    seat: fields.seat,                      // 1 or 2; seat 1 wins ties
    random: fields.random,                  // deterministic, from the seed
  });
}

export function defineBot({ id, name, version, blurb, decideBid }) {
  if (!id || typeof decideBid !== "function") {
    throw new Error("defineBot needs an id and a decideBid(visibleState) function");
  }
  return Object.freeze({ id, name, version: version || "v1", blurb: blurb || "", decideBid });
}

// A bid is valid only if it is an integer above cost, not above the
// ceiling, and the bot still has enough capacity. Anything else
// (null, a non-integer, an out-of-range number) is a pass, with the
// reason recorded in the duel log so replays can explain it.
export function validateBidAgainstRules(bid, visibleState) {
  if (bid === null || bid === undefined) return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (visibleState.myCapacityLeft < visibleState.orderCapacity) {
    return { valid: false, reason: "not enough capacity left" };
  }
  if (bid <= visibleState.cost) return { valid: false, reason: "bid not above cost " + visibleState.cost };
  if (bid > visibleState.priceCeiling) return { valid: false, reason: "bid above ceiling " + visibleState.priceCeiling };
  return { valid: true, reason: "valid bid" };
}

export const PASS = null;
