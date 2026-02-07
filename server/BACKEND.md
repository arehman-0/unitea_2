# UniTea Backend Overview

This document summarizes the backend modules, APIs, and scheduled workers currently implemented in the UniTea server.

## 1) Auth and Identity (Blind Token)

- Email verification using one-time codes (no email stored in DB; only HMAC of normalized email).
- Blind-token-style registration: client sends public key, server signs it.
- Login uses challenge-response with the client private key.
- Token renewal uses the same challenge-response flow.

### Endpoints
- POST /auth/request-code
- POST /auth/verify-code
- POST /auth/register
- POST /auth/challenge
- POST /auth/login
- POST /auth/refresh

### Persistence
- email_registry, pending_verifications, verification_tokens, tokens, challenges, sessions

## 2) Rumor Core API

- Create rumors (anonymous via token ID).
- List and fetch rumors.
- Delete own rumors (soft delete).

### Endpoints
- GET /rumors
- GET /rumors/:rumorId
- POST /rumors (x-session-id required)
- DELETE /rumors/:rumorId (x-session-id required)

### Persistence
- rumors

## 3) Comment and Vote Ingestion

- Users do not vote true/false. A comment is the vote signal.
- Each comment creates a vote event in rumor_votes.
- Velocity tracking in a rolling window triggers swarm lock.
- User can optionally send predicted stance; semantic layer may override auto labels.

### Endpoints
- POST /rumors/:rumorId/comments (x-session-id required)
- GET /rumors/:rumorId/comments
- GET /rumors/:rumorId/velocity

### Persistence
- rumor_comments, rumor_votes

### Swarm Lock
- If recent votes in the window exceed a dynamic threshold, rumor status becomes probation and swarm lock activates.
- Comments are still accepted; votes created during swarm lock are shadowed (weight 0) to avoid signaling bots.

## 4) Trust Score Engine v1

- Weighted trust aggregation using user trust scores.
- Forgetting factor (exponential decay toward baseline).
- Retroactive trust update at finalization.
- Correlation-based weighting (QRA-inspired): users with high correlation are downweighted.
- Finalized rumor scores are frozen and not recomputed later.

### Endpoints
- GET /trust/users/:tokenId
- POST /trust/rumors/:rumorId/score (x-session-id required)
- POST /trust/rumors/:rumorId/finalize (x-session-id required)
- GET /trust/rumors/:rumorId/promotion

### Promotion Rule
- A rumor is promoted when:
  - trust_score >= PROMOTION_TRUST_SCORE
  - consensus_confidence >= PROMOTION_CONFIDENCE
  - swarm_lock_active is false
- Promotions are re-evaluated on a schedule and can be demoted if thresholds are no longer met.

### Persistence
- user_trust, user_correlations
- rumors fields: trust_score, consensus_outcome, consensus_confidence, finalized_at, is_promoted, promoted_at
- rumor_votes fields: vote_weight, is_shadowed
- rumor_comments fields: stance, stance_confidence, stance_source

## 5) Semantic Clustering Pipeline (Prep)

- Comment-level TF-IDF vectors stored in semantic_comment_features.
- Placeholder LSI vector uses top-k TF-IDF terms (full LSI can be added later).
- Stance auto-labeling uses a simple keyword heuristic (confirm vs refute) when stance_source is not user.
- Semantic jobs queue for asynchronous processing.

### Endpoints (x-semantic-key required)
- POST /semantic/jobs
- POST /semantic/comments/:commentId/features
- POST /semantic/comments/:commentId/stance
- POST /semantic/rumors/:rumorId/clusters
- POST /semantic/comments/:commentId/assign
- GET /semantic/rumors/:rumorId/clusters

### Persistence
- semantic_jobs
- semantic_comment_features
- semantic_clusters
- semantic_assignments

## 6) Background Workers (Scheduled)

- Vote cleanup (old vote events).
- Semantic job processing (TF-IDF/stance).
- Correlation detection (pairwise stance alignment on finalized rumors).
- Trust refresh (batch decay of all user trust).
- Promotion recalculation (promote/demote on thresholds).

## Environment Variables (Key)

- SUPABASE_URL, SUPABASE_SERVICE_KEY
- EMAIL_HMAC_SECRET
- GMAIL_USER, GMAIL_APP_PASSWORD
- SEMANTIC_API_KEY
- VELOCITY_* (window/threshold/multiplier)
- TRUST_* (baseline/min/max/reward/penalty/half-life)
- CORRELATION_* (window/interval/max users)
- PROMOTION_* (trust score, confidence)
- WORKER intervals/batch sizes

## Notes

- No admin-only controls are required for truth. Promotion and trust changes are purely rule-based.
- The semantic pipeline can be extended to full TF-IDF + LSI/SVD in a separate worker or service.
- Correlation weighting follows the QRA principle: highly correlated users have reduced weight.
- If a rumor is finalized, its trust_score remains a historical snapshot.
