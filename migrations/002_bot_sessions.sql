alter table bot_chats add column if not exists session_address text;
alter table bot_chats add column if not exists session_key text;

create table if not exists link_codes (
  code text primary key,
  account text not null,
  session_address text not null,
  session_key text not null,
  session_expiry bigint not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
