const express = require("express");
const cors = require("cors");
const { authRouter } = require("./auth/router");
const { rumorsRouter } = require("./rumors/router");
const { trustRouter } = require("./trust/router");
const { semanticRouter } = require("./semantic/router");
const { config } = require("./config");
const { deleteOldVotes } = require("./rumors/store");
const { processSemanticJobs } = require("./semantic/worker");
const { runCorrelationDetection } = require("./trust/correlation_worker");
const { runTrustRefresh } = require("./trust/refresh_worker");
const { runPromotionRecalc } = require("./trust/promotion_worker");

const app = express();

app.use(cors({ origin: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/auth", authRouter);
app.use("/rumors", rumorsRouter);
app.use("/trust", trustRouter);
app.use("/semantic", semanticRouter);

async function runVoteCleanup() {
  const retentionMs = config.voteRetentionDays * 24 * 60 * 60 * 1000;
  const beforeIso = new Date(Date.now() - retentionMs).toISOString();
  const result = await deleteOldVotes(beforeIso);
  if (result.error) {
    console.warn("Vote cleanup failed.");
  }
}

setInterval(() => {
  runVoteCleanup().catch(() => {
    console.warn("Vote cleanup failed.");
  });
}, config.cleanupIntervalMinutes * 60 * 1000);

setInterval(() => {
  processSemanticJobs().catch(() => {
    console.warn("Semantic job processing failed.");
  });
}, config.semanticWorkerIntervalSeconds * 1000);

setInterval(() => {
  runCorrelationDetection().catch(() => {
    console.warn("Correlation detection failed.");
  });
}, config.correlationIntervalMinutes * 60 * 1000);

setInterval(() => {
  runTrustRefresh().catch(() => {
    console.warn("Trust refresh failed.");
  });
}, config.trustRefreshIntervalMinutes * 60 * 1000);

setInterval(() => {
  runPromotionRecalc().catch(() => {
    console.warn("Promotion recalculation failed.");
  });
}, config.promotionRecalcIntervalMinutes * 60 * 1000);

app.listen(config.port, () => {
  console.log(`UniTea auth server running on port ${config.port}`);
});
