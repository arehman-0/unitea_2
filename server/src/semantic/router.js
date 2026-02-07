const express = require("express");
const crypto = require("crypto");
const { config } = require("../config");
const {
  enqueueSemanticJob,
  updateCommentStance,
  upsertCommentFeatures,
  upsertCluster,
  upsertAssignment,
  listClusters,
  listCommentIdsByRumor,
  listAssignmentsByCommentIds
} = require("./store");

const semanticRouter = express.Router();

function requireSemanticKey(req, res, next) {
  const apiKey = String(req.header("x-semantic-key") || "").trim();
  if (!config.semanticApiKey) {
    return res.status(503).json({ error: "semantic_api_key_not_configured" });
  }
  if (apiKey !== config.semanticApiKey) {
    return res.status(401).json({ error: "invalid_semantic_key" });
  }
  return next();
}

function nowIso() {
  return new Date().toISOString();
}

semanticRouter.post("/comments/:commentId/stance", requireSemanticKey, async (req, res) => {
  const commentId = String(req.params.commentId || "").trim();
  const stance = String(req.body.stance || "").trim();
  const confidence = req.body.confidence;

  if (!commentId || !stance) {
    return res.status(400).json({ error: "comment_id_and_stance_required" });
  }

  const updateResult = await updateCommentStance(commentId, stance, confidence || null);
  if (updateResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ commentId, stance, confidence: confidence || null });
});

semanticRouter.post("/comments/:commentId/features", requireSemanticKey, async (req, res) => {
  const commentId = String(req.params.commentId || "").trim();
  const tfidfVector = req.body.tfidfVector || null;
  const lsiVector = req.body.lsiVector || null;

  if (!commentId) {
    return res.status(400).json({ error: "comment_id_required" });
  }

  const upsertResult = await upsertCommentFeatures(commentId, tfidfVector, lsiVector, nowIso());
  if (upsertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ commentId, status: "updated" });
});

semanticRouter.post("/rumors/:rumorId/clusters", requireSemanticKey, async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  const label = req.body.label || null;
  const centroidVector = req.body.centroidVector || null;

  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const clusterId = req.body.clusterId || crypto.randomUUID();
  const upsertResult = await upsertCluster({
    cluster_id: clusterId,
    rumor_id: rumorId,
    label,
    centroid_vector: centroidVector
  });

  if (upsertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.status(201).json({ clusterId });
});

semanticRouter.post("/comments/:commentId/assign", requireSemanticKey, async (req, res) => {
  const commentId = String(req.params.commentId || "").trim();
  const clusterId = String(req.body.clusterId || "").trim();
  const similarity = req.body.similarity || null;

  if (!commentId || !clusterId) {
    return res.status(400).json({ error: "comment_id_and_cluster_id_required" });
  }

  const upsertResult = await upsertAssignment({
    comment_id: commentId,
    cluster_id: clusterId,
    similarity
  });

  if (upsertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ commentId, clusterId });
});

semanticRouter.get("/rumors/:rumorId/clusters", async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const clusterResult = await listClusters(rumorId);
  if (clusterResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const commentResult = await listCommentIdsByRumor(rumorId);
  if (commentResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const commentIds = (commentResult.data || []).map((row) => row.comment_id);
  if (commentIds.length === 0) {
    return res.json({ clusters: clusterResult.data || [], assignments: [] });
  }

  const assignmentResult = await listAssignmentsByCommentIds(commentIds);
  if (assignmentResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({
    clusters: clusterResult.data || [],
    assignments: assignmentResult.data || []
  });
});

semanticRouter.post("/jobs", requireSemanticKey, async (req, res) => {
  const rumorId = String(req.body.rumorId || "").trim();
  const commentId = String(req.body.commentId || "").trim();
  if (!rumorId || !commentId) {
    return res.status(400).json({ error: "rumor_id_and_comment_id_required" });
  }

  const jobId = crypto.randomUUID();
  const insertResult = await enqueueSemanticJob({
    job_id: jobId,
    rumor_id: rumorId,
    comment_id: commentId,
    status: "pending"
  });

  if (insertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.status(201).json({ jobId });
});

module.exports = { semanticRouter };
