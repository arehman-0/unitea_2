const express = require("express");
const { config } = require("../config");
const {
  getEmailRegistry,
  insertEmailRegistry,
  getPendingVerification,
  upsertPendingVerification,
  deletePendingVerification,
  getVerificationToken,
  insertVerificationToken,
  deleteVerificationToken,
  getToken,
  insertToken,
  updateToken,
  createChallenge,
  getChallenge,
  deleteChallenge,
  createSession
} = require("./store");
const {
  normalizeEmail,
  hmacEmail,
  randomCode,
  randomToken,
  signServer,
  verifyClientSignature,
  tokenIdFromPublicKey
} = require("./crypto");
const { sendVerificationCode } = require("./email");
const { upsertUserTrust } = require("../trust/store");

const authRouter = express.Router();

function nowMs() {
  return Date.now();
}

function addMinutes(minutes) {
  return nowMs() + minutes * 60 * 1000;
}

function addDays(days) {
  return nowMs() + days * 24 * 60 * 60 * 1000;
}

function isExpired(expiresAt) {
  return nowMs() > expiresAt;
}

function ensureTokenActive(token) {
  return nowMs() <= token.graceUntil;
}

function toIso(ms) {
  return new Date(ms).toISOString();
}

function parseIso(iso) {
  return Date.parse(iso);
}

function isExpiredIso(iso) {
  return nowMs() > parseIso(iso);
}

authRouter.post("/request-code", async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!email) {
    return res.status(400).json({ error: "email_required" });
  }

  const emailHash = hmacEmail(email);
  const existingEmail = await getEmailRegistry(emailHash);
  if (existingEmail.error) {
    return res.status(500).json({ error: "db_error" });
  }
  if (existingEmail.data) {
    return res.status(409).json({ error: "email_already_registered" });
  }

  const code = randomCode();
  const expiresAt = toIso(addMinutes(config.verificationCodeTtlMinutes));
  const upsertResult = await upsertPendingVerification(emailHash, code, expiresAt);
  if (upsertResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  try {
    await sendVerificationCode(email, code);
  } catch (error) {
    return res.status(500).json({ error: "email_send_failed" });
  }
  res.json({ status: "sent" });
});

authRouter.post("/verify-code", async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const code = String(req.body.code || "").trim();
  if (!email || !code) {
    return res.status(400).json({ error: "email_and_code_required" });
  }

  const emailHash = hmacEmail(email);
  const pendingResult = await getPendingVerification(emailHash);
  if (pendingResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const pending = pendingResult.data;
  if (!pending || pending.code !== code || isExpiredIso(pending.expires_at)) {
    return res.status(400).json({ error: "invalid_or_expired_code" });
  }

  const deletePending = await deletePendingVerification(emailHash);
  if (deletePending.error) {
    return res.status(500).json({ error: "db_error" });
  }
  const verificationToken = randomToken(24);
  const tokenInsert = await insertVerificationToken(
    verificationToken,
    emailHash,
    toIso(addMinutes(config.verificationTokenTtlMinutes))
  );
  if (tokenInsert.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ verificationToken });
});

authRouter.post("/register", async (req, res) => {
  const { verificationToken, publicKeyPem } = req.body;
  if (!verificationToken || !publicKeyPem) {
    return res.status(400).json({ error: "verification_token_and_public_key_required" });
  }

  const recordResult = await getVerificationToken(verificationToken);
  if (recordResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const record = recordResult.data;
  if (!record || isExpiredIso(record.expires_at)) {
    return res.status(400).json({ error: "invalid_or_expired_verification_token" });
  }

  const existingEmail = await getEmailRegistry(record.email_hmac);
  if (existingEmail.error) {
    return res.status(500).json({ error: "db_error" });
  }
  if (existingEmail.data) {
    return res.status(409).json({ error: "email_already_registered" });
  }

  const tokenId = tokenIdFromPublicKey(publicKeyPem);
  const existingToken = await getToken(tokenId);
  if (existingToken.error) {
    return res.status(500).json({ error: "db_error" });
  }
  if (existingToken.data) {
    return res.status(409).json({ error: "token_already_registered" });
  }

  const serverSignature = signServer(publicKeyPem);
  const issuedAt = nowMs();
  const expiresAt = addDays(config.tokenTtlDays);
  const graceUntil = addDays(config.tokenTtlDays + config.tokenGraceDays);

  const tokenInsert = await insertToken({
    token_id: tokenId,
    public_key_pem: publicKeyPem,
    server_signature: serverSignature,
    issued_at: toIso(issuedAt),
    expires_at: toIso(expiresAt),
    grace_until: toIso(graceUntil),
    last_refresh_at: toIso(issuedAt)
  });
  if (tokenInsert.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const trustInsert = await upsertUserTrust(tokenId, config.trustBaseline, toIso(issuedAt));
  if (trustInsert.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const registryInsert = await insertEmailRegistry(record.email_hmac);
  if (registryInsert.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const deleteTokenResult = await deleteVerificationToken(verificationToken);
  if (deleteTokenResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({
    tokenId,
    serverSignature,
    expiresAt,
    graceUntil
  });
});

authRouter.post("/challenge", async (req, res) => {
  const tokenId = String(req.body.tokenId || "");
  const action = String(req.body.action || "login");
  const tokenResult = await getToken(tokenId);
  if (tokenResult.error) {
    return res.status(500).json({ error: "db_error" });
  }
  const token = tokenResult.data;

  if (!token || !ensureTokenActive({ graceUntil: parseIso(token.grace_until) })) {
    return res.status(401).json({ error: "token_inactive" });
  }

  const challengeId = randomToken(18);
  const nonce = randomToken(24);
  const createResult = await createChallenge({
    challenge_id: challengeId,
    token_id: tokenId,
    action,
    nonce,
    expires_at: toIso(addMinutes(config.challengeTtlMinutes))
  });
  if (createResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ challengeId, nonce });
});

authRouter.post("/login", async (req, res) => {
  const { tokenId, challengeId, signature } = req.body;
  const tokenResult = await getToken(tokenId);
  const challengeResult = await getChallenge(challengeId);
  if (tokenResult.error || challengeResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const token = tokenResult.data;
  const challenge = challengeResult.data;

  if (!token || !challenge || challenge.token_id !== tokenId || isExpiredIso(challenge.expires_at)) {
    return res.status(400).json({ error: "invalid_challenge" });
  }

  if (challenge.action !== "login") {
    return res.status(400).json({ error: "invalid_challenge_action" });
  }

  const ok = verifyClientSignature(token.public_key_pem, challenge.nonce, signature);
  if (!ok) {
    return res.status(401).json({ error: "invalid_signature" });
  }

  const deleteResult = await deleteChallenge(challengeId);
  if (deleteResult.error) {
    return res.status(500).json({ error: "db_error" });
  }
  const sessionId = randomToken(24);
  const sessionExpires = addMinutes(config.sessionTtlMinutes);
  const sessionResult = await createSession({
    session_id: sessionId,
    token_id: tokenId,
    expires_at: toIso(sessionExpires)
  });
  if (sessionResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ sessionId, expiresAt: sessionExpires });
});

authRouter.post("/refresh", async (req, res) => {
  const { tokenId, challengeId, signature } = req.body;
  const tokenResult = await getToken(tokenId);
  const challengeResult = await getChallenge(challengeId);
  if (tokenResult.error || challengeResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  const token = tokenResult.data;
  const challenge = challengeResult.data;

  if (!token || !challenge || challenge.token_id !== tokenId || isExpiredIso(challenge.expires_at)) {
    return res.status(400).json({ error: "invalid_challenge" });
  }

  if (challenge.action !== "refresh") {
    return res.status(400).json({ error: "invalid_challenge_action" });
  }

  if (!ensureTokenActive({ graceUntil: parseIso(token.grace_until) })) {
    return res.status(401).json({ error: "token_inactive" });
  }

  const ok = verifyClientSignature(token.public_key_pem, challenge.nonce, signature);
  if (!ok) {
    return res.status(401).json({ error: "invalid_signature" });
  }

  const deleteResult = await deleteChallenge(challengeId);
  if (deleteResult.error) {
    return res.status(500).json({ error: "db_error" });
  }
  const refreshedAt = nowMs();
  const updatedExpires = addDays(config.tokenTtlDays);
  const updatedGrace = addDays(config.tokenTtlDays + config.tokenGraceDays);
  const updateResult = await updateToken(tokenId, {
    expires_at: toIso(updatedExpires),
    grace_until: toIso(updatedGrace),
    last_refresh_at: toIso(refreshedAt)
  });
  if (updateResult.error) {
    return res.status(500).json({ error: "db_error" });
  }

  res.json({ tokenId, expiresAt: updatedExpires, graceUntil: updatedGrace });
});

module.exports = { authRouter };
