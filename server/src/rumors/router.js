const express = require("express");
const crypto = require("crypto");
const { getSession } = require("../auth/store");
const { config } = require("../config");
const { enqueueSemanticJob } = require("../semantic/store");
const {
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
  updateVoteShadow
} = require("./store");

const rumorsRouter = express.Router();

function nowIso() {
  return new Date().toISOString();
}

function parseLimit(value) {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return 20;
  }
  return Math.min(parsed, 100);
}

function parseOffset(value) {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

function minutesAgoIso(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

async function getVelocityThreshold(rumorId) {
  const sinceIso = minutesAgoIso(config.velocityWindowMinutes);
  const [recentResult, allResult, activeResult] = await Promise.all([
    countRecentVotes(rumorId, sinceIso),
    countRecentVotesAll(sinceIso),
    countActiveRumors()
  ]);

  if (recentResult.error || allResult.error || activeResult.error) {
    return { error: "db_error" };
  }

  const recentVotes = recentResult.count || 0;
  const totalVotes = allResult.count || 0;
  const activeRumors = Math.max(activeResult.count || 0, 1);
  const avgVotes = totalVotes / activeRumors;
  const dynamicThreshold = Math.ceil(avgVotes * config.velocityMultiplier);
  const threshold = Math.max(config.velocityThreshold, dynamicThreshold);

  return {
    recentVotes,
    threshold,
    dynamicThreshold,
    avgVotes,
    windowMinutes: config.velocityWindowMinutes
  };
}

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

rumorsRouter.get("/", async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const offset = parseOffset(req.query.offset);
  const listResult = await listRumors(limit, offset);

  if (listResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ rumors: listResult.data || [] });
});

rumorsRouter.get("/:rumorId", async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const rumorResult = await getRumorById(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor || rumor.is_deleted) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  if (rumor.token_id === req.tokenId) {
    return res.status(403).json({ error: "author_cannot_comment" });
  }

  res.json({ rumor });
});

rumorsRouter.post("/", requireSession, async (req, res) => {
  const content = String(req.body.content || "").trim();
  if (!content) {
    return res.status(400).json({ error: "content_required" });
  }

  const rumorId = crypto.randomUUID();
  const insertResult = await createRumor({
    rumor_id: rumorId,
    token_id: req.tokenId,
    content,
    status: "neutral",
    trust_score: 0,
    is_deleted: false
  });

  if (insertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.status(201).json({ rumorId });
});

rumorsRouter.delete("/:rumorId", requireSession, async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const rumorResult = await getRumorById(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor || rumor.is_deleted) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  if (rumor.token_id !== req.tokenId) {
    return res.status(403).json({ error: "not_authorized" });
  }

  const deleteResult = await markRumorDeleted(rumorId, nowIso());
  if (deleteResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ status: "deleted" });
});

rumorsRouter.post("/:rumorId/comments", requireSession, async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  const content = String(req.body.content || "").trim();
  const predictedStance = String(req.body.predictedStance || "").trim();
  const predictedConfidence = req.body.predictedConfidence;
  if (!rumorId || !content) {
    return res.status(400).json({ error: "rumor_id_and_content_required" });
  }

  const rumorResult = await getRumorById(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor || rumor.is_deleted) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  const commentId = crypto.randomUUID();
  const insertResult = await createComment({
    comment_id: commentId,
    rumor_id: rumorId,
    token_id: req.tokenId,
    content,
    stance: predictedStance || null,
    stance_confidence: typeof predictedConfidence === "number" ? predictedConfidence : null,
    stance_source: predictedStance ? "user" : "auto"
  });

  if (insertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const voteId = crypto.randomUUID();
  const voteResult = await createVoteEvent({
    vote_id: voteId,
    rumor_id: rumorId,
    token_id: req.tokenId,
    comment_id: commentId
  });
  if (voteResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const jobResult = await enqueueSemanticJob({
    job_id: crypto.randomUUID(),
    rumor_id: rumorId,
    comment_id: commentId,
    status: "pending"
  });
  if (jobResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  let swarmLocked = rumor.swarm_lock_active;
  if (!swarmLocked) {
    const velocity = await getVelocityThreshold(rumorId);
    if (velocity.error) {
      return res.status(500).json({ error: "db_error" });
    }

    if (velocity.recentVotes >= velocity.threshold) {
      const lockResult = await setSwarmLock(rumorId, nowIso());
      if (lockResult.error) {
        return res.status(500).json({ error: "db_error" });
      }
      swarmLocked = true;
    }
  }

  if (swarmLocked) {
    const shadowResult = await updateVoteShadow(voteId, 0, true);
    if (shadowResult.error) {
      return res.status(500).json({ error: "db_error" });
    }
  }

  res.status(201).json({ commentId });
});

rumorsRouter.get("/:rumorId/velocity", async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const rumorResult = await getRumorById(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor || rumor.is_deleted) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  const velocity = await getVelocityThreshold(rumorId);
  if (velocity.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({
    rumorId,
    swarmLocked: rumor.swarm_lock_active,
    windowMinutes: velocity.windowMinutes,
    recentVotes: velocity.recentVotes,
    threshold: velocity.threshold,
    dynamicThreshold: velocity.dynamicThreshold,
    avgVotes: velocity.avgVotes
  });
});

rumorsRouter.get("/:rumorId/comments", async (req, res) => {
  const rumorId = String(req.params.rumorId || "").trim();
  if (!rumorId) {
    return res.status(400).json({ error: "rumor_id_required" });
  }

  const rumorResult = await getRumorById(rumorId);
  if (rumorResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const rumor = rumorResult.data;
  if (!rumor || rumor.is_deleted) {
    return res.status(404).json({ error: "rumor_not_found" });
  }

  const limit = parseLimit(req.query.limit);
  const offset = parseOffset(req.query.offset);
  const listResult = await listComments(rumorId, limit, offset);

  if (listResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ comments: listResult.data || [] });
});

module.exports = { rumorsRouter };
