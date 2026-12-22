// SPDX-License-Identifier: MIT
// The duel engine, exactly as the brief states it:
//  - exactly 30 delivery orders, capacity 1-5, ceiling 8-28 points
//  - each bot starts EACH playing with 24 capacity units
//  - hidden integer bid or pass; valid only above cost (3/unit),
//    at or below the ceiling, with enough capacity left
//  - lowest valid bid wins; equal bids go to the fixed seat priority
//    (SEAT 1, shown on every screen); no valid bid = nobody wins
//  - winner spends the capacity and earns bid - cost
//  - the same order sequence is played twice with seats swapped;
//    higher total wins the duel, equal totals are a draw.
// Same seed + same two bots always produce the identical log, whose
// short hash is shown on the arena and replay screens.
import { makeVisibleStateForBot, validateBidAgainstRules } from "./bot-interface-visible-state.js";
import { botLabel } from "./reference-bots-sprint-marge-taktik-zufall.js";

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 1; // fixed: seat 1 wins equal bids

export function seedToUint32(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(uint32) {
  let a = uint32 >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrdersFromSeed(seed) {
  const rand = mulberry32(seedToUint32("orders:" + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      capacity: 1 + Math.floor(rand() * 5),   // 1..5
      ceiling: 8 + Math.floor(rand() * 21),   // 8..28
    });
  }
  return orders;
}

// Deterministic per-bot, per-order random value for seeded bots.
function botRandomValue(seed, botId, playing, orderIndex) {
  const rand = mulberry32(seedToUint32(seed + ":" + botId + ":" + playing + ":" + orderIndex));
  return rand();
}

export function explainRound(round, seat1Bot, seat2Bot) {
  const [a, b] = [round.bids.seat1, round.bids.seat2];
  const name = (seat) => botLabel(seat === 1 ? seat1Bot : seat2Bot);
  if (round.winnerSeat === 0) {
    if (round.ceiling <= round.cost) {
      return "No valid bid possible: ceiling " + round.ceiling + " is not above cost " +
        round.cost + " (" + round.capacity + " units x 3) — the order goes to nobody.";
    }
    return "No valid bid (" + name(1) + ": " + round.reasons.seat1 + "; " +
      name(2) + ": " + round.reasons.seat2 + ") — the order goes to nobody.";
  }
  const winnerBid = round.winnerSeat === 1 ? a : b;
  const loserBid = round.winnerSeat === 1 ? b : a;
  const loserValid = round.winnerSeat === 1 ? round.valid.seat2 : round.valid.seat1;
  if (!loserValid) {
    const loserSeat = round.winnerSeat === 1 ? 2 : 1;
    const loserCapacity = round.capacityAfter["seat" + loserSeat];
    const because = loserCapacity < round.capacity
      ? "had only " + loserCapacity + " capacity left for a " + round.capacity + "-unit order"
      : round.reasons["seat" + loserSeat];
    return name(round.winnerSeat) + " wins: the only valid bid (" + winnerBid +
      ", earns " + round.earned + "); " + name(loserSeat) + " " + because + ".";
  }
  if (winnerBid === loserBid) {
    return "Equal bids at " + winnerBid + " — fixed seat priority gives it to seat " +
      SEAT_PRIORITY + " (" + name(SEAT_PRIORITY) + ").";
  }
  return name(round.winnerSeat) + " wins with the lowest valid bid " + winnerBid +
    " against " + loserBid + ", earning " + round.earned + " (bid - cost " + round.cost + ").";
}

function runOnePlaying(seed, playing, seat1Bot, seat2Bot, orders) {
  const bots = { 1: seat1Bot, 2: seat2Bot };
  const capacityLeft = { 1: START_CAPACITY, 2: START_CAPACITY };
  const score = { 1: 0, 2: 0 };
  const rounds = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.capacity;
    const bids = {}, valid = {}, reasons = {};
    for (const seat of [1, 2]) {
      const visible = makeVisibleStateForBot({
        orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
        orderCapacity: order.capacity, priceCeiling: order.ceiling, cost,
        myCapacityLeft: capacityLeft[seat], myScore: score[seat], seat,
        random: botRandomValue(seed, bots[seat].id, playing, order.index),
      });
      let bid = null;
      try { bid = bots[seat].decideBid(visible); } catch { bid = null; }
      const check = validateBidAgainstRules(bid, visible);
      bids["seat" + seat] = bid === undefined ? null : bid;
      valid["seat" + seat] = check.valid;
      reasons["seat" + seat] = check.reason;
    }
    let winnerSeat = 0;
    if (valid.seat1 && valid.seat2) {
      winnerSeat = bids.seat1 <= bids.seat2 ? SEAT_PRIORITY : 2; // tie -> seat 1
    } else if (valid.seat1) winnerSeat = 1;
    else if (valid.seat2) winnerSeat = 2;
    let earned = 0;
    if (winnerSeat !== 0) {
      earned = bids["seat" + winnerSeat] - cost;
      capacityLeft[winnerSeat] -= order.capacity;
      score[winnerSeat] += earned;
    }
    const round = {
      playing, orderIndex: order.index, capacity: order.capacity,
      ceiling: order.ceiling, cost, bids, valid, reasons, winnerSeat, earned,
      capacityAfter: { seat1: capacityLeft[1], seat2: capacityLeft[2] },
      scoreAfter: { seat1: score[1], seat2: score[2] },
    };
    round.why = explainRound(round, seat1Bot, seat2Bot);
    rounds.push(round);
  }
  return {
    playing, seat1BotId: seat1Bot.id, seat2BotId: seat2Bot.id,
    startCapacity: START_CAPACITY, rounds,
    scores: { seat1: score[1], seat2: score[2] },
    capacityLeft: { seat1: capacityLeft[1], seat2: capacityLeft[2] },
  };
}

export function hashDuelLog(canonicalText) {
  // cyrb53-style double hash -> 12 hex chars, stable across runs.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < canonicalText.length; i++) {
    const ch = canonicalText.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
  return (hex(h2) + hex(h1)).slice(0, 12);
}

export function canonicalLogText(log) {
  const copy = { ...log };
  delete copy.hash;
  return JSON.stringify(copy);
}

export function runDuel(botA, botB, seed) {
  const orders = generateOrdersFromSeed(seed);
  const playing1 = runOnePlaying(seed, 1, botA, botB, orders); // A seat 1
  const playing2 = runOnePlaying(seed, 2, botB, botA, orders); // seats swapped
  const totals = {
    [botA.id]: playing1.scores.seat1 + playing2.scores.seat2,
    [botB.id]: playing1.scores.seat2 + playing2.scores.seat1,
  };
  const winnerBotId = totals[botA.id] === totals[botB.id] ? null
    : totals[botA.id] > totals[botB.id] ? botA.id : botB.id;
  const log = {
    format: "botarena-duel-log/1",
    seed: String(seed),
    bots: [
      { id: botA.id, name: botA.name, version: botA.version },
      { id: botB.id, name: botB.name, version: botB.version },
    ],
    rules: {
      orders: ORDERS_PER_DUEL, startCapacityEachPlaying: START_CAPACITY,
      costPerUnit: COST_PER_UNIT, seatPriorityOnTies: SEAT_PRIORITY,
      lowestValidBidWins: true, noValidBidGoesToNobody: true,
      sameSequenceTwiceSeatsSwapped: true,
    },
    orders, playings: [playing1, playing2], totals, winnerBotId,
  };
  log.hash = hashDuelLog(canonicalLogText(log));
  return log;
}

// Flatten both playings into one 60-step timeline for arena / replay.
export function duelTimeline(log) {
  const steps = [];
  for (const playing of log.playings) {
    for (const round of playing.rounds) steps.push({ playing, round });
  }
  return steps;
}
