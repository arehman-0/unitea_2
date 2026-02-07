const { config } = require("../config");
const { listPromotableRumors, updateRumorPromotion } = require("./store");

function nowIso() {
  return new Date().toISOString();
}

async function runPromotionRecalc() {
  let offset = 0;
  while (true) {
    const batchResult = await listPromotableRumors(
      config.promotionRecalcBatchSize,
      offset
    );
    if (batchResult.error) {
      return;
    }

    const batch = batchResult.data || [];
    if (batch.length === 0) {
      break;
    }

    for (const rumor of batch) {
      const confidenceValue =
        typeof rumor.consensus_confidence === "number"
          ? rumor.consensus_confidence
          : null;

      const canPromote =
        !rumor.swarm_lock_active &&
        rumor.trust_score >= config.promotionTrustScore &&
        confidenceValue !== null &&
        confidenceValue >= config.promotionConfidence;

      if (canPromote && !rumor.is_promoted) {
        await updateRumorPromotion(rumor.rumor_id, true, nowIso());
        continue;
      }

      if (!canPromote && rumor.is_promoted) {
        await updateRumorPromotion(rumor.rumor_id, false, null);
      }
    }

    if (batch.length < config.promotionRecalcBatchSize) {
      break;
    }
    offset += config.promotionRecalcBatchSize;
  }
}

module.exports = { runPromotionRecalc };
