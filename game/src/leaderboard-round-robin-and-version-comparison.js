// SPDX-License-Identifier: MIT
// Leaderboard: round-robin of every built-in bot. Each pair meets on
// several seeds, and every duel already plays the sequence twice with
// seats swapped, so both seat orders are covered for every pair.
// League points: 3 per win, 1 per draw, 0 per loss, plus average
// duel score. Version comparison: version X and version Y each face
// the same three opponents on the same seeds; we diff the totals and
// list every order whose winner or earnings changed.
import { runDuel } from "./duel-engine-seeded-orders-and-hash.js";
import { botLabel } from "./reference-bots-sprint-marge-taktik-zufall.js";

export function runRoundRobinLeaderboard(bots, seedBase, seedsPerPair) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreSum: 0, averageScore: 0,
  }]));
  const matches = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (let k = 0; k < seedsPerPair; k++) {
        const seed = String(Number(seedBase) + k * 7919 + i * 131 + j * 17);
        const log = runDuel(bots[i], bots[j], seed);
        matches.push({ aId: bots[i].id, bId: bots[j].id, seed, hash: log.hash,
          totals: log.totals, winnerBotId: log.winnerBotId });
        for (const bot of [bots[i], bots[j]]) {
          const row = table.get(bot.id);
          row.played++;
          row.scoreSum += log.totals[bot.id];
          if (log.winnerBotId === null) { row.draws++; row.leaguePoints += 1; }
          else if (log.winnerBotId === bot.id) { row.wins++; row.leaguePoints += 3; }
          else row.losses++;
        }
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.averageScore = row.played ? row.scoreSum / row.played : 0;
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore);
  return { rows, matches, seedsPerPair };
}

function outcomeForBot(log, botId, playingIndex, orderIndex) {
  const playing = log.playings[playingIndex];
  const round = playing.rounds[orderIndex];
  const seat = playing.seat1BotId === botId ? 1 : 2;
  const won = round.winnerSeat === seat;
  return {
    won, earned: won ? round.earned : 0,
    bid: round.bids["seat" + seat],
    winnerSeat: round.winnerSeat,
  };
}

export function compareBotVersions(versionX, versionY, opponents, seedBase, seedsPerOpponent) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
  for (const opponent of opponents) {
    let sumX = 0, sumY = 0;
    for (let k = 0; k < seedsPerOpponent; k++) {
      const seed = String(Number(seedBase) + k * 104729);
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      sumX += logX.totals[versionX.id];
      sumY += logY.totals[versionY.id];
      if (logX.winnerBotId === versionX.id) winsX++; else if (!logX.winnerBotId) drawsX++;
      if (logY.winnerBotId === versionY.id) winsY++; else if (!logY.winnerBotId) drawsY++;
      for (let p = 0; p < 2; p++) {
        for (let o = 0; o < 30; o++) {
          const ox = outcomeForBot(logX, versionX.id, p, o);
          const oy = outcomeForBot(logY, versionY.id, p, o);
          if (ox.won !== oy.won || ox.earned !== oy.earned) {
            changedOrders.push({
              opponent: botLabel(opponent), seed, playing: p + 1, order: o + 1,
              capacity: logX.orders[o].capacity, ceiling: logX.orders[o].ceiling,
              xBid: ox.bid, yBid: oy.bid, xEarned: ox.earned, yEarned: oy.earned,
              change: oy.earned > ox.earned ? "Y gains" : oy.earned < ox.earned ? "Y loses" : "winner flips",
            });
          }
        }
      }
    }
    totalX += sumX; totalY += sumY;
    perOpponent.push({ opponent, sumX, sumY, diff: sumY - sumX });
  }
  return {
    versionX, versionY, opponents, seedBase, seedsPerOpponent,
    perOpponent, changedOrders, totalX, totalY, diff: totalY - totalX,
    winsX, winsY, drawsX, drawsY,
    duelsEach: opponents.length * seedsPerOpponent,
  };
}
