const { config } = require("../config");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function decayScore(score, lastUpdatedIso) {
  if (!lastUpdatedIso) {
    return score;
  }

  const lastUpdated = Date.parse(lastUpdatedIso);
  if (Number.isNaN(lastUpdated)) {
    return score;
  }

  const elapsedDays = (Date.now() - lastUpdated) / (24 * 60 * 60 * 1000);
  if (elapsedDays <= 0) {
    return score;
  }

  const lambda = Math.log(2) / config.trustHalfLifeDays;
  const baseline = config.trustBaseline;
  const decayed = baseline + (score - baseline) * Math.exp(-lambda * elapsedDays);
  return clamp(decayed, config.trustMin, config.trustMax);
}

function applyTrustDelta(currentScore, delta) {
  const updated = currentScore + delta;
  return clamp(updated, config.trustMin, config.trustMax);
}

module.exports = {
  decayScore,
  applyTrustDelta
};
