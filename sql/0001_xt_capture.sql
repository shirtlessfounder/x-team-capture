create table if not exists xt_posts (
  id bigserial primary key,
  x_post_id text not null unique,
  x_user_id text not null,
  x_username text not null,
  x_name text,
  post_url text not null,
  text text,
  posted_at timestamptz not null,
  conversation_id text,
  is_quote boolean not null default false,
  quoted_post_id text,
  media jsonb not null default '[]'::jsonb,
  raw_payload jsonb not null,
  first_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists xt_posts_username_posted_at_idx
  on xt_posts (x_username, posted_at desc);
create index if not exists xt_posts_posted_at_idx
  on xt_posts (posted_at desc);
create index if not exists xt_posts_is_quote_idx
  on xt_posts (is_quote);

create table if not exists xt_user_cursors (
  id bigserial primary key,
  x_user_id text not null unique,
  x_username text not null unique,
  last_seen_post_id text,
  last_polled_at timestamptz,
  last_error_at timestamptz,
  last_error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'niyant'
  ) THEN
    GRANT ALL PRIVILEGES ON TABLE xt_posts TO niyant;
    GRANT ALL PRIVILEGES ON TABLE xt_user_cursors TO niyant;
    GRANT ALL PRIVILEGES ON SEQUENCE xt_posts_id_seq TO niyant;
    GRANT ALL PRIVILEGES ON SEQUENCE xt_user_cursors_id_seq TO niyant;
  END IF;
END $$;
