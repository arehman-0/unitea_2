const express = require("express");
const { getSession } = require("../auth/store");
const { config } = require("../config");
const {
  getUserTrust,
  upsertUserTrust,
  listUserTrust,
  listVotesForRumor,
  listCommentStances,
  updateRumorConsensus,
  updateRumorTrustScore,
  getRumorScoreState,
  listUserCorrelations,
  getRumorPromotionData
} = require("./store");
const { decayScore, applyTrustDelta } = require("./service");

const trustRouter = express.Router();

async function requireSession(req, res, next) {
  const sessionId = String(req.header("x-session-id") || "").trim();
  if (!sessionId) {
    return res.status(401).json({ error: "session_required" });
  }

  const sessionResult = await getSession(sessionId);
  if (sessionResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const session = sessionResult.data;
  if (!session) {
    return res.status(401).json({ error: "invalid_session" });
  }

  if (Date.now() > Date.parse(session.expires_at)) {
    return res.status(401).json({ error: "session_expired" });
  }

  req.tokenId = session.token_id;
  return next();
}

function nowIso() {
  return new Date().toISOString();
}

trustRouter.get("/users/:tokenId", async (req, res) => {
  const tokenId = String(req.params.tokenId || "").trim();
  if (!tokenId) {
    return res.status(400).json({ error: "token_id_required" });
  }

  const trustResult = await getUserTrust(tokenId);
  if (trustResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  if (!trustResult.data) {
    return res.status(404).json({ error: "trust_not_found" });
  }

  const decayed = decayScore(trustResult.data.score, trustResult.data.last_updated);
  res.json({
    tokenId,
    score: trustResult.data.score,
    decayedScore: decayed,
    lastUpdated: trustResult.data.last_updated
  });
});

trustRouter.post("/rumors/:rumorId/score", requireSession, async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const scoreState = await getRumorScoreState(rumorId);
  if (scoreState.error) {
    return res.status(500).json({ error: "db_error" });
  }
  if (scoreState.data && scoreState.data.finalized_at) {
    return res.json({ rumorId, trustScore: scoreState.data.trust_score, voters: 0 });
  }

  const votesResult = await listVotesForRumor(rumorId);
  if (votesResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const votes = votesResult.data || [];
  if (votes.length === 0) {
    await updateRumorTrustScore(rumorId, 0);
    return res.json({ rumorId, trustScore: 0, voters: 0 });
  }

  const uniqueTokenIds = [...new Set(votes.map((vote) => vote.token_id))];
  const trustResult = await listUserTrust(uniqueTokenIds);
  if (trustResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const correlationResult = await listUserCorrelations(uniqueTokenIds);
  if (correlationResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const trustByToken = new Map();
  for (const trust of trustResult.data || []) {
    trustByToken.set(trust.token_id, trust);
  }

  const correlationMap = new Map();
  for (const row of correlationResult.data || []) {
    const key = `${row.token_id_a}:${row.token_id_b}`;
    const reverseKey = `${row.token_id_b}:${row.token_id_a}`;
    correlationMap.set(key, row.correlation);
    correlationMap.set(reverseKey, row.correlation);
  }

  let totalWeight = 0;
  let weightedSum = 0;

  for (const tokenId of uniqueTokenIds) {
    const trust = trustByToken.get(tokenId);
    const score = trust ? decayScore(trust.score, trust.last_updated) : config.trustBaseline;
    let corrSum = 0;
    let corrCount = 0;
    for (const otherId of uniqueTokenIds) {
      if (otherId === tokenId) {
        continue;
      }
      const corr = correlationMap.get(`${tokenId}:${otherId}`);
      if (typeof corr === "number") {
        corrSum += corr;
        corrCount += 1;
      }
    }

    const avgCorr = corrCount > 0 ? corrSum / corrCount : 0;
    const correlationWeight = 1 / (1 + avgCorr);
    const weight = Math.max(config.correlationWeightMin, correlationWeight);
    totalWeight += weight;
    weightedSum += score * weight;
  }

  const trustScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
  const updateResult = await updateRumorTrustScore(rumorId, trustScore);
  if (updateResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ rumorId, trustScore, voters: uniqueTokenIds.length });
});

trustRouter.post("/rumors/:rumorId/finalize", requireSession, async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  const outcome = String(req.body.outcome || "").trim();
  const confidence = req.body.confidence;

  if (!rumorId || !outcome) {
    return res.status(400).json({ error: "rumor_id_and_outcome_required" });
  }

  const stancesResult = await listCommentStances(rumorId);
  if (stancesResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const stances = stancesResult.data || [];
  const stanceByToken = new Map();
  for (const stance of stances) {
    if (!stance.stance) {
      continue;
    }
    if (!stanceByToken.has(stance.token_id)) {
      stanceByToken.set(stance.token_id, new Map());
    }
    const tokenStances = stanceByToken.get(stance.token_id);
    const current = tokenStances.get(stance.stance) || 0;
    tokenStances.set(stance.stance, current + 1);
  }

  const tokenIds = [...stanceByToken.keys()];
  const trustResult = await listUserTrust(tokenIds);
  if (trustResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const correlationResult = await listUserCorrelations(tokenIds);
  if (correlationResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const trustByToken = new Map();
  for (const trust of trustResult.data || []) {
    trustByToken.set(trust.token_id, trust);
  }

  const correlationMap = new Map();
  for (const row of correlationResult.data || []) {
    const key = `${row.token_id_a}:${row.token_id_b}`;
    const reverseKey = `${row.token_id_b}:${row.token_id_a}`;
    correlationMap.set(key, row.correlation);
    correlationMap.set(reverseKey, row.correlation);
  }

  const updates = [];
  for (const tokenId of tokenIds) {
    const stanceCounts = stanceByToken.get(tokenId);
    let topStance = null;
    let topCount = 0;
    for (const [stance, count] of stanceCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topStance = stance;
      }
    }

    let corrSum = 0;
    let corrCount = 0;
    for (const otherId of tokenIds) {
      if (otherId === tokenId) {
        continue;
      }
      const corr = correlationMap.get(`${tokenId}:${otherId}`);
      if (typeof corr === "number") {
        corrSum += corr;
        corrCount += 1;
      }
    }

    const avgCorr = corrCount > 0 ? corrSum / corrCount : 0;
    const correlationWeight = 1 / (1 + avgCorr);
    const weight = Math.max(config.correlationWeightMin, correlationWeight);

    const trust = trustByToken.get(tokenId);
    const currentScore = trust ? decayScore(trust.score, trust.last_updated) : config.trustBaseline;
    const aligned = topStance === outcome;
    const delta = (aligned ? config.trustReward : -config.trustPenalty) * weight;
    const newScore = applyTrustDelta(currentScore, delta);

    updates.push({ tokenId, newScore });
  }

  for (const update of updates) {
    const result = await upsertUserTrust(update.tokenId, update.newScore, nowIso());
    if (result.error) {
      return res.status(500).json({ error: "db_error" });
    }
  }

  const rumorResult = await getRumorPromotionData(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  const numericConfidence = typeof confidence === "number" ? confidence : null;
  const canPromote =
    rumor &&
    !rumor.swarm_lock_active &&
    rumor.trust_score >= config.promotionTrustScore &&
    numericConfidence !== null &&
    numericConfidence >= config.promotionConfidence;

  const promoteUpdate = canPromote && !rumor.is_promoted
    ? { is_promoted: true, promoted_at: nowIso() }
    : {};

  const consensusUpdate = await updateRumorConsensus(rumorId, {
    status: "emergent_truth",
    consensus_outcome: outcome,
    consensus_confidence: confidence || null,
    finalized_at: nowIso(),
    ...promoteUpdate
  });
  if (consensusUpdate.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ rumorId, outcome, updatedUsers: updates.length });
});

trustRouter.get("/rumors/:rumorId/promotion", async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const rumorResult = await getRumorPromotionData(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  const meetsTrust = rumor.trust_score >= config.promotionTrustScore;
  const meetsSwarm = !rumor.swarm_lock_active;
  const confidenceValue = typeof rumor.consensus_confidence === "number" ? rumor.consensus_confidence : null;
  const meetsConfidence = confidenceValue !== null && confidenceValue >= config.promotionConfidence;

  res.json({
    rumorId,
    isPromoted: rumor.is_promoted,
    checks: {
      trustScore: rumor.trust_score,
      trustThreshold: config.promotionTrustScore,
      trustPass: meetsTrust,
      swarmLocked: rumor.swarm_lock_active,
      swarmPass: meetsSwarm,
      consensusConfidence: confidenceValue,
      confidenceThreshold: config.promotionConfidence,
      confidencePass: meetsConfidence
    }
  });
});

module.exports = { trustRouter };
