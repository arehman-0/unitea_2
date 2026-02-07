const { supabase } = require("../db/supabase");

async function enqueueSemanticJob(job) {
  return supabase.from("semantic_jobs").insert(job);
}

async function listPendingSemanticJobs(limit) {
  return supabase
    .from("semantic_jobs")
    .select("job_id, rumor_id, comment_id, status, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(limit);
}

async function updateSemanticJobStatus(jobId, status) {
  return supabase.from("semantic_jobs").update({ status }).eq("job_id", jobId);
}

async function updateCommentStance(commentId, stance, confidence) {
  return supabase
    .from("rumor_comments")
    .update({ stance, stance_confidence: confidence })
    .eq("comment_id", commentId);
}

async function updateCommentStanceAuto(commentId, stance, confidence) {
  return supabase
    .from("rumor_comments")
    .update({ stance, stance_confidence: confidence, stance_source: "auto" })
    .eq("comment_id", commentId)
    .or("stance_source.is.null,stance_source.neq.user");
}

async function upsertCommentFeatures(commentId, tfidfVector, lsiVector, updatedAt) {
  return supabase.from("semantic_comment_features").upsert({
    comment_id: commentId,
    tfidf_vector: tfidfVector,
    lsi_vector: lsiVector,
    updated_at: updatedAt
  });
}

async function upsertCluster(cluster) {
  return supabase.from("semantic_clusters").upsert(cluster);
}

async function upsertAssignment(assignment) {
  return supabase.from("semantic_assignments").upsert(assignment);
}

async function listClusters(rumorId) {
  return supabase
    .from("semantic_clusters")
    .select("cluster_id, rumor_id, label, centroid_vector, created_at")
    .eq("rumor_id", rumorId);
}

async function listCommentIdsByRumor(rumorId) {
  return supabase
    .from("rumor_comments")
    .select("comment_id")
    .eq("rumor_id", rumorId);
}

async function listCommentsByRumor(rumorId) {
  return supabase
    .from("rumor_comments")
    .select("comment_id, content, stance")
    .eq("rumor_id", rumorId);
}

async function listAssignmentsByCommentIds(commentIds) {
  return supabase
    .from("semantic_assignments")
    .select("comment_id, cluster_id, similarity, created_at")
    .in("comment_id", commentIds);
}

module.exports = {
  enqueueSemanticJob,
  listPendingSemanticJobs,
  updateSemanticJobStatus,
  updateCommentStance,
  updateCommentStanceAuto,
  upsertCommentFeatures,
  upsertCluster,
  upsertAssignment,
  listClusters,
  listCommentIdsByRumor,
  listCommentsByRumor,
  listAssignmentsByCommentIds
};
