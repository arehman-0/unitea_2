const { config } = require("../config");
const {
  listPendingSemanticJobs,
  updateSemanticJobStatus,
  listCommentsByRumor,
  upsertCommentFeatures,
  updateCommentStanceAuto
} = require("./store");

function nowIso() {
  return new Date().toISOString();
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function buildTfidfVectors(comments, maxTerms) {
  const docTokens = comments.map((comment) => tokenize(comment.content));
  const termDocCounts = new Map();

  for (const tokens of docTokens) {
    const seen = new Set(tokens);
    for (const term of seen) {
      termDocCounts.set(term, (termDocCounts.get(term) || 0) + 1);
    }
  }

  const totalDocs = docTokens.length || 1;

  return comments.map((comment, index) => {
    const tokens = docTokens[index];
    const termCounts = new Map();
    for (const term of tokens) {
      termCounts.set(term, (termCounts.get(term) || 0) + 1);
    }

    const tfidf = [];
    for (const [term, count] of termCounts.entries()) {
      const tf = count / tokens.length;
      const df = termDocCounts.get(term) || 1;
      const idf = Math.log(totalDocs / df);
      tfidf.push([term, tf * idf]);
    }

    tfidf.sort((a, b) => b[1] - a[1]);
    const trimmed = tfidf.slice(0, maxTerms);

    return {
      commentId: comment.comment_id,
      tfidf: trimmed,
      lsi: trimmed
    };
  });
}

function detectStance(text) {
  const tokens = tokenize(text);
  if (tokens.length === 0) {
    return null;
  }

  const confirmTerms = new Set([
    "true",
    "real",
    "confirmed",
    "happened",
    "verified",
    "saw",
    "witnessed",
    "legit",
    "accurate"
  ]);
  const refuteTerms = new Set([
    "false",
    "fake",
    "hoax",
    "rumor",
    "lie",
    "made",
    "up",
    "didnt",
    "didn't",
    "not",
    "no",
    "debunked"
  ]);

  let confirmHits = 0;
  let refuteHits = 0;
  for (const token of tokens) {
    if (confirmTerms.has(token)) {
      confirmHits += 1;
    }
    if (refuteTerms.has(token)) {
      refuteHits += 1;
    }
  }

  if (confirmHits === 0 && refuteHits === 0) {
    return null;
  }

  const total = confirmHits + refuteHits;
  const diff = Math.abs(confirmHits - refuteHits);
  const confidence = Math.min(1, diff / (total + 1));

  if (confirmHits > refuteHits) {
    return { stance: "confirm", confidence };
  }
  if (refuteHits > confirmHits) {
    return { stance: "refute", confidence };
  }

  return null;
}

async function processSemanticJobs() {
  const jobsResult = await listPendingSemanticJobs(config.semanticJobBatchSize);
  if (jobsResult.error) {
    return;
  }

  const jobs = jobsResult.data || [];
  for (const job of jobs) {
    const markResult = await updateSemanticJobStatus(job.job_id, "in_progress");
    if (markResult.error) {
      continue;
    }

    const commentsResult = await listCommentsByRumor(job.rumor_id);
    if (commentsResult.error) {
      await updateSemanticJobStatus(job.job_id, "failed");
      continue;
    }

    const comments = commentsResult.data || [];
    if (comments.length === 0) {
      await updateSemanticJobStatus(job.job_id, "completed");
      continue;
    }

    const vectors = buildTfidfVectors(comments, config.semanticMaxTerms);
    for (const vector of vectors) {
      await upsertCommentFeatures(
        vector.commentId,
        vector.tfidf,
        vector.lsi,
        nowIso()
      );
    }

    for (const comment of comments) {
      const stanceResult = detectStance(comment.content);
      if (!stanceResult) {
        continue;
      }
      await updateCommentStanceAuto(
        comment.comment_id,
        stanceResult.stance,
        stanceResult.confidence
      );
    }

    await updateSemanticJobStatus(job.job_id, "completed");
  }
}

module.exports = { processSemanticJobs };
