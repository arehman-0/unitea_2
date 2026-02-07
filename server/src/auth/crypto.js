const crypto = require("crypto");
const { config } = require("../config");

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function hmacEmail(email) {
  const normalized = normalizeEmail(email);
  return crypto.createHmac("sha256", config.emailHmacSecret).update(normalized).digest("hex");
}

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function base64Url(data) {
  return Buffer.from(data).toString("base64url");
}

function signServer(data) {
  const buffer = Buffer.from(data);
  return crypto.sign(null, buffer, config.serverKeyPair.privateKey).toString("base64url");
}

function verifyClientSignature(publicKeyPem, data, signatureBase64Url) {
  const buffer = Buffer.from(data);
  const signature = Buffer.from(signatureBase64Url, "base64url");
  return crypto.verify(null, buffer, publicKeyPem, signature);
}

function tokenIdFromPublicKey(publicKeyPem) {
  return crypto.createHash("sha256").update(publicKeyPem).digest("base64url");
}

module.exports = {
  normalizeEmail,
  hmacEmail,
  randomCode,
  randomToken,
  base64Url,
  signServer,
  verifyClientSignature,
  tokenIdFromPublicKey
};
