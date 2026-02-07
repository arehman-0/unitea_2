const { supabase } = require("../db/supabase");

async function getUserTrust(tokenId) {
  return supabase
    .from("user_trust")
    .select("token_id, score, last_updated")
    .eq("token_id", tokenId)
    .maybeSingle();
}

async function upsertUserTrust(tokenId, score, lastUpdated) {
  return supabase.from("user_trust").upsert({
    token_id: tokenId,
    score,
    last_updated: lastUpdated
  });
}

async function listUserTrust(tokenIds) {
  return supabase
    .from("user_trust")
    .select("token_id, score, last_updated")
    .in("token_id", tokenIds);
}

async function listVotesForRumor(rumorId) {
  return supabase
    .from("rumor_votes")
    .select("vote_id, token_id, comment_id, created_at")
    .eq("rumor_id", rumorId);
}

async function listCommentStances(rumorId) {
  return supabase
    .from("rumor_comments")
    .select("comment_id, token_id, stance, stance_confidence")
    .eq("rumor_id", rumorId)
    .not("stance", "is", null);
}

async function updateRumorConsensus(rumorId, updates) {
  return supabase.from("rumors").update(updates).eq("rumor_id", rumorId);
}

async function updateRumorTrustScore(rumorId, trustScore) {
  return supabase.from("rumors").update({ trust_score: trustScore }).eq("rumor_id", rumorId);
}

async function getRumorScoreState(rumorId) {
  return supabase
    .from("rumors")
    .select("trust_score, finalized_at")
    .eq("rumor_id", rumorId)
    .maybeSingle();
}

async function getRumorPromotionData(rumorId) {
  return supabase
    .from("rumors")
    .select("trust_score, swarm_lock_active, is_promoted, consensus_confidence")
    .eq("rumor_id", rumorId)
    .maybeSingle();
}

async function listUserCorrelations(tokenIds) {
  return supabase
    .from("user_correlations")
    .select("token_id_a, token_id_b, correlation")
    .or(`token_id_a.in.(${tokenIds.join(",")}),token_id_b.in.(${tokenIds.join(",")})`);
}

async function upsertUserCorrelation(tokenIdA, tokenIdB, correlation, updatedAt) {
  return supabase.from("user_correlations").upsert({
    token_id_a: tokenIdA,
    token_id_b: tokenIdB,
    correlation,
    updated_at: updatedAt
  });
}

async function listFinalizedRumors(sinceIso) {
  return supabase
    .from("rumors")
    .select("rumor_id, finalized_at")
    .not("finalized_at", "is", null)
    .gte("finalized_at", sinceIso);
}

async function listPromotableRumors(limit, offset) {
  return supabase
    .from("rumors")
    .select("rumor_id, trust_score, consensus_confidence, swarm_lock_active, is_promoted")
    .not("finalized_at", "is", null)
    .eq("is_deleted", false)
    .order("finalized_at", { ascending: false })
    .range(offset, offset + limit - 1);
}

async function updateRumorPromotion(rumorId, isPromoted, promotedAt) {
  return supabase
    .from("rumors")
    .update({ is_promoted: isPromoted, promoted_at: promotedAt })
    .eq("rumor_id", rumorId);
}

async function listUserTrustBatch(limit, offset) {
  return supabase
    .from("user_trust")
    .select("token_id, score, last_updated")
    .order("last_updated", { ascending: true })
    .range(offset, offset + limit - 1);
}

module.exports = {
  getUserTrust,
  upsertUserTrust,
  listUserTrust,
  listVotesForRumor,
  listCommentStances,
  updateRumorConsensus,
  updateRumorTrustScore,
  getRumorScoreState,
  getRumorPromotionData,
  listUserCorrelations,
  upsertUserCorrelation,
  listFinalizedRumors,
  listUserTrustBatch,
  listPromotableRumors,
  updateRumorPromotion
};
