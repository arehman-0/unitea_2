const { supabase } = require("../db/supabase");

async function createRumor(rumor) {
  return supabase.from("rumors").insert(rumor);
}

async function getRumorById(rumorId) {
  return supabase
    .from("rumors")
    .select("rumor_id, token_id, content, status, trust_score, is_deleted, deleted_at, created_at")
    .eq("rumor_id", rumorId)
    .maybeSingle();
}

async function listRumors(limit, offset) {
  return supabase
    .from("rumors")
    .select("rumor_id, token_id, content, status, trust_score, created_at")
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
}

async function markRumorDeleted(rumorId, deletedAt) {
  return supabase
    .from("rumors")
    .update({ is_deleted: true, deleted_at: deletedAt })
    .eq("rumor_id", rumorId);
}

async function createComment(comment) {
  return supabase.from("rumor_comments").insert(comment);
}

async function createVoteEvent(vote) {
  return supabase.from("rumor_votes").insert(vote);
}

async function updateVoteShadow(voteId, voteWeight, isShadowed) {
  return supabase
    .from("rumor_votes")
    .update({ vote_weight: voteWeight, is_shadowed: isShadowed })
    .eq("vote_id", voteId);
}

async function countRecentVotes(rumorId, sinceIso) {
  return supabase
    .from("rumor_votes")
    .select("vote_id", { count: "exact", head: true })
    .eq("rumor_id", rumorId)
    .gte("created_at", sinceIso);
}

async function countRecentVotesAll(sinceIso) {
  return supabase
    .from("rumor_votes")
    .select("vote_id", { count: "exact", head: true })
    .gte("created_at", sinceIso);
}

async function countActiveRumors() {
  return supabase
    .from("rumors")
    .select("rumor_id", { count: "exact", head: true })
    .eq("is_deleted", false);
}

async function setSwarmLock(rumorId, lockedAt) {
  return supabase
    .from("rumors")
    .update({ status: "probation", swarm_lock_active: true, swarm_locked_at: lockedAt })
    .eq("rumor_id", rumorId);
}

async function listComments(rumorId, limit, offset) {
  return supabase
    .from("rumor_comments")
    .select("comment_id, rumor_id, token_id, content, created_at")
    .eq("rumor_id", rumorId)
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);
}

async function deleteOldVotes(beforeIso) {
  return supabase.from("rumor_votes").delete().lt("created_at", beforeIso);
}

module.exports = {
  createRumor,
  getRumorById,
  listRumors,
  markRumorDeleted,
  createComment,
  listComments,
  createVoteEvent,
  countRecentVotes,
  countRecentVotesAll,
  countActiveRumors,
  setSwarmLock,
  deleteOldVotes,
  updateVoteShadow
};
