const { config } = require("../config");
const { listUserTrustBatch, upsertUserTrust } = require("./store");
const { decayScore } = require("./service");

function nowIso() {
  return new Date().toISOString();
}

async function runTrustRefresh() {
  let offset = 0;
  while (true) {
    const batchResult = await listUserTrustBatch(config.trustRefreshBatchSize, offset);
    if (batchResult.error) {
      return;
    }

    const batch = batchResult.data || [];
    if (batch.length === 0) {
      break;
    }

    for (const user of batch) {
      const decayed = decayScore(user.score, user.last_updated);
      if (decayed === user.score) {
        continue;
      }
      await upsertUserTrust(user.token_id, decayed, nowIso());
    }

    if (batch.length < config.trustRefreshBatchSize) {
      break;
    }
    offset += config.trustRefreshBatchSize;
  }
}

module.exports = { runTrustRefresh };
