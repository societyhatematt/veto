create table if not exists bot_chats (
  chat_id text primary key,
  account text,
  token_hint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists sponsorships (
  account text primary key,
  trades integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create table if not exists verdict_log (
  id bigserial primary key,
  token text not null,
  status text not null,
  created_at timestamptz not null default now()
);
