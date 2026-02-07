const crypto = require("crypto");
const dotenv = require("dotenv");

dotenv.config();

const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  emailHmacSecret: process.env.EMAIL_HMAC_SECRET || null,
  serverKeyPair: null,
  supabaseUrl: process.env.SUPABASE_URL || null,
  supabaseServiceKey: process.env.SUPABASE_SERVICE_KEY || null,
  gmailUser: process.env.GMAIL_USER || null,
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || null,
  tokenTtlDays: 90,
  tokenGraceDays: 14,
  verificationCodeTtlMinutes: 10,
  verificationTokenTtlMinutes: 15,
  challengeTtlMinutes: 5,
  sessionTtlMinutes: 60,
  velocityWindowMinutes: parseInt(process.env.VELOCITY_WINDOW_MINUTES || "10", 10),
  velocityThreshold: parseInt(process.env.VELOCITY_THRESHOLD || "20", 10),
  velocityMultiplier: parseFloat(process.env.VELOCITY_MULTIPLIER || "2"),
  voteRetentionDays: parseInt(process.env.VOTE_RETENTION_DAYS || "30", 10),
  cleanupIntervalMinutes: parseInt(process.env.CLEANUP_INTERVAL_MINUTES || "60", 10),
  trustBaseline: parseFloat(process.env.TRUST_BASELINE || "2.5"),
  trustMin: parseFloat(process.env.TRUST_MIN || "0"),
  trustMax: parseFloat(process.env.TRUST_MAX || "5"),
  trustReward: parseFloat(process.env.TRUST_REWARD || "0.2"),
  trustPenalty: parseFloat(process.env.TRUST_PENALTY || "0.3"),
  trustHalfLifeDays: parseFloat(process.env.TRUST_HALF_LIFE_DAYS || "60"),
  correlationWeightMin: parseFloat(process.env.CORRELATION_WEIGHT_MIN || "0.2"),
  correlationWindowDays: parseInt(process.env.CORRELATION_WINDOW_DAYS || "30", 10),
  correlationIntervalMinutes: parseInt(process.env.CORRELATION_INTERVAL_MINUTES || "60", 10),
  correlationMaxUsersPerRumor: parseInt(process.env.CORRELATION_MAX_USERS_PER_RUMOR || "200", 10),
  semanticApiKey: process.env.SEMANTIC_API_KEY || null,
  semanticWorkerIntervalSeconds: parseInt(process.env.SEMANTIC_WORKER_INTERVAL_SECONDS || "15", 10),
  semanticJobBatchSize: parseInt(process.env.SEMANTIC_JOB_BATCH_SIZE || "10", 10),
  semanticMaxTerms: parseInt(process.env.SEMANTIC_MAX_TERMS || "50", 10),
  promotionTrustScore: parseFloat(process.env.PROMOTION_TRUST_SCORE || "3.5"),
  promotionConfidence: parseFloat(process.env.PROMOTION_CONFIDENCE || "0.7"),
  trustRefreshIntervalMinutes: parseInt(process.env.TRUST_REFRESH_INTERVAL_MINUTES || "120", 10),
  trustRefreshBatchSize: parseInt(process.env.TRUST_REFRESH_BATCH_SIZE || "500", 10),
  promotionRecalcIntervalMinutes: parseInt(process.env.PROMOTION_RECALC_INTERVAL_MINUTES || "180", 10),
  promotionRecalcBatchSize: parseInt(process.env.PROMOTION_RECALC_BATCH_SIZE || "200", 10)
};

if (!config.emailHmacSecret) {
  config.emailHmacSecret = crypto.randomBytes(32).toString("hex");
  console.warn("EMAIL_HMAC_SECRET not set; using ephemeral secret. Set in env for stable behavior.");
}

const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
config.serverKeyPair = { publicKey, privateKey };

module.exports = { config };
