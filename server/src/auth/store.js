const { supabase } = require("../db/supabase");

async function getEmailRegistry(emailHmac) {
  return supabase.from("email_registry").select("email_hmac").eq("email_hmac", emailHmac).maybeSingle();
}

async function insertEmailRegistry(emailHmac) {
  return supabase.from("email_registry").insert({ email_hmac: emailHmac });
}

async function getPendingVerification(emailHmac) {
  return supabase
    .from("pending_verifications")
    .select("email_hmac, code, expires_at")
    .eq("email_hmac", emailHmac)
    .maybeSingle();
}

async function upsertPendingVerification(emailHmac, code, expiresAt) {
  return supabase
    .from("pending_verifications")
    .upsert({ email_hmac: emailHmac, code, expires_at: expiresAt });
}

async function deletePendingVerification(emailHmac) {
  return supabase.from("pending_verifications").delete().eq("email_hmac", emailHmac);
}

async function getVerificationToken(token) {
  return supabase
    .from("verification_tokens")
    .select("token, email_hmac, expires_at")
    .eq("token", token)
    .maybeSingle();
}

async function insertVerificationToken(token, emailHmac, expiresAt) {
  return supabase.from("verification_tokens").insert({
    token,
    email_hmac: emailHmac,
    expires_at: expiresAt
  });
}

async function deleteVerificationToken(token) {
  return supabase.from("verification_tokens").delete().eq("token", token);
}

async function getToken(tokenId) {
  return supabase
    .from("tokens")
    .select("token_id, public_key_pem, server_signature, issued_at, expires_at, grace_until, last_refresh_at")
    .eq("token_id", tokenId)
    .maybeSingle();
}

async function insertToken(token) {
  return supabase.from("tokens").insert(token);
}

async function updateToken(tokenId, updates) {
  return supabase.from("tokens").update(updates).eq("token_id", tokenId);
}

async function createChallenge(challenge) {
  return supabase.from("challenges").insert(challenge);
}

async function getChallenge(challengeId) {
  return supabase
    .from("challenges")
    .select("challenge_id, token_id, action, nonce, expires_at")
    .eq("challenge_id", challengeId)
    .maybeSingle();
}

async function deleteChallenge(challengeId) {
  return supabase.from("challenges").delete().eq("challenge_id", challengeId);
}

async function createSession(session) {
  return supabase.from("sessions").insert(session);
}

async function getSession(sessionId) {
  return supabase
    .from("sessions")
    .select("session_id, token_id, expires_at")
    .eq("session_id", sessionId)
    .maybeSingle();
}

module.exports = {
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
  createSession,
  getSession
};
