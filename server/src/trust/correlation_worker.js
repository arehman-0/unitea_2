const { config } = require("../config");
const {
  listFinalizedRumors,
  listCommentStances,
  upsertUserCorrelation
} = require("./store");

function nowIso() {
  return new Date().toISOString();
}

function daysAgoIso(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function pickDominantStance(stanceCounts) {
  let topStance = null;
  let topCount = 0;
  for (const [stance, count] of stanceCounts.entries()) {
    if (count > topCount) {
      topCount = count;
      topStance = stance;
    }
  }
  return topStance;
}

async function runCorrelationDetection() {
  const sinceIso = daysAgoIso(config.correlationWindowDays);
  const rumorsResult = await listFinalizedRumors(sinceIso);
  if (rumorsResult.error) {
    return;
  }

  const pairStats = new Map();

  for (const rumor of rumorsResult.data || []) {
    const stancesResult = await listCommentStances(rumor.rumor_id);
    if (stancesResult.error) {
      continue;
    }

    const stanceByToken = new Map();
    for (const row of stancesResult.data || []) {
      if (!row.stance) {
        continue;
      }
      if (!stanceByToken.has(row.token_id)) {
        stanceByToken.set(row.token_id, new Map());
      }
      const stanceCounts = stanceByToken.get(row.token_id);
      stanceCounts.set(row.stance, (stanceCounts.get(row.stance) || 0) + 1);
    }

    const tokenIds = [...stanceByToken.keys()].slice(0, config.correlationMaxUsersPerRumor);
    const dominantStances = new Map();
    for (const tokenId of tokenIds) {
      dominantStances.set(tokenId, pickDominantStance(stanceByToken.get(tokenId)));
    }

    for (let i = 0; i < tokenIds.length; i += 1) {
      for (let j = i + 1; j < tokenIds.length; j += 1) {
        const a = tokenIds[i];
        const b = tokenIds[j];
        const stanceA = dominantStances.get(a);
        const stanceB = dominantStances.get(b);
        if (!stanceA || !stanceB) {
          continue;
        }

        const key = `${a}:${b}`;
        const stat = pairStats.get(key) || { same: 0, total: 0 };
        stat.total += 1;
        if (stanceA === stanceB) {
          stat.same += 1;
        }
        pairStats.set(key, stat);
      }
    }
  }

  const updatedAt = nowIso();
  for (const [key, stat] of pairStats.entries()) {
    const [tokenIdA, tokenIdB] = key.split(":");
    const correlation = stat.total > 0 ? stat.same / stat.total : 0;
    await upsertUserCorrelation(tokenIdA, tokenIdB, correlation, updatedAt);
  }
}

module.exports = { runCorrelationDetection };
