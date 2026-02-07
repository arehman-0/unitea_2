create table if not exists email_registry (
  email_hmac text primary key,
  created_at timestamptz not null default now()
);

create table if not exists pending_verifications (
  email_hmac text primary key,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists verification_tokens (
  token text primary key,
  email_hmac text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists tokens (
  token_id text primary key,
  public_key_pem text not null,
  server_signature text not null,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  grace_until timestamptz not null,
  last_refresh_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists challenges (
  challenge_id text primary key,
  token_id text not null references tokens (token_id) on delete cascade,
  action text not null,
  nonce text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  session_id text primary key,
  token_id text not null references tokens (token_id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists rumors (
  rumor_id text primary key,
  token_id text not null references tokens (token_id) on delete cascade,
  content text not null,
  status text not null default 'neutral',
  trust_score numeric not null default 0,
  swarm_lock_active boolean not null default false,
  swarm_locked_at timestamptz,
  consensus_outcome text,
  consensus_confidence numeric,
  finalized_at timestamptz,
  is_promoted boolean not null default false,
  promoted_at timestamptz,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists rumor_comments (
  comment_id text primary key,
  rumor_id text not null references rumors (rumor_id) on delete cascade,
  token_id text not null references tokens (token_id) on delete cascade,
  content text not null,
  stance text,
  stance_confidence numeric,
  stance_source text not null default 'auto',
  created_at timestamptz not null default now()
);

create table if not exists user_trust (
  token_id text primary key references tokens (token_id) on delete cascade,
  score numeric not null,
  last_updated timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists user_correlations (
  token_id_a text not null references tokens (token_id) on delete cascade,
  token_id_b text not null references tokens (token_id) on delete cascade,
  correlation numeric not null,
  updated_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (token_id_a, token_id_b)
);

create table if not exists rumor_votes (
  vote_id text primary key,
  rumor_id text not null references rumors (rumor_id) on delete cascade,
  token_id text not null references tokens (token_id) on delete cascade,
  comment_id text references rumor_comments (comment_id) on delete set null,
  vote_weight numeric not null default 1,
  is_shadowed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists semantic_jobs (
  job_id text primary key,
  rumor_id text not null references rumors (rumor_id) on delete cascade,
  comment_id text not null references rumor_comments (comment_id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists semantic_comment_features (
  comment_id text primary key references rumor_comments (comment_id) on delete cascade,
  tfidf_vector jsonb,
  lsi_vector jsonb,
  updated_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists semantic_clusters (
  cluster_id text primary key,
  rumor_id text not null references rumors (rumor_id) on delete cascade,
  label text,
  centroid_vector jsonb,
  created_at timestamptz not null default now()
);

create table if not exists semantic_assignments (
  comment_id text primary key references rumor_comments (comment_id) on delete cascade,
  cluster_id text not null references semantic_clusters (cluster_id) on delete cascade,
  similarity numeric,
  created_at timestamptz not null default now()
);

create index if not exists rumors_created_at_idx on rumors (created_at desc);
create index if not exists rumors_status_idx on rumors (status);
create index if not exists rumor_comments_rumor_id_idx on rumor_comments (rumor_id);
create index if not exists rumor_votes_rumor_id_idx on rumor_votes (rumor_id);
create index if not exists rumor_votes_created_at_idx on rumor_votes (created_at desc);
create index if not exists rumor_comments_stance_idx on rumor_comments (rumor_id, stance);
create index if not exists semantic_jobs_status_idx on semantic_jobs (status);
create index if not exists semantic_clusters_rumor_id_idx on semantic_clusters (rumor_id);
