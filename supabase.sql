-- 在 Supabase 的 SQL Editor 貼上整份，按 Run。
-- 內容在手機上就已加密，資料庫只看得到密文；第一支連上的手機會設定通行碼。
create table if not exists trip_meta (k text primary key, v text not null);
create table if not exists trip_rows (id text primary key, kind text not null, data text not null, t bigint not null, rev bigint not null);
create index if not exists trip_rows_rev on trip_rows (rev);
create sequence if not exists trip_rev;
alter table trip_meta enable row level security;
alter table trip_rows enable row level security;
revoke all on trip_meta, trip_rows from anon, authenticated;

create or replace function trip_check(p_secret text) returns void language plpgsql security definer set search_path = public as $$
declare h text := encode(sha256(convert_to(p_secret, 'utf8')), 'hex');
begin
  if length(coalesce(p_secret, '')) < 32 then raise exception 'bad secret'; end if;
  insert into trip_meta values ('secret', h) on conflict (k) do nothing;
  if (select v from trip_meta where k = 'secret') <> h then raise exception 'bad secret'; end if;
end $$;

create or replace function trip_pull(p_secret text, p_since bigint) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform trip_check(p_secret);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 't', t, 'rev', rev,
            'data', case when kind = 'blob' then null else data end) order by rev), '[]'::jsonb)
          from (select * from trip_rows where rev > p_since order by rev limit 400) q);
end $$;

create or replace function trip_get(p_secret text, p_id text) returns text language plpgsql security definer set search_path = public as $$
begin
  perform trip_check(p_secret);
  return (select data from trip_rows where id = p_id);
end $$;

create or replace function trip_push(p_secret text, p_rows jsonb) returns integer language plpgsql security definer set search_path = public as $$
declare r jsonb; n integer := 0;
begin
  perform trip_check(p_secret);
  perform pg_advisory_xact_lock(42);
  for r in select * from jsonb_array_elements(p_rows) loop
    if length(r->>'data') > 4000000 then raise exception 'too large'; end if;
    insert into trip_rows values (r->>'id', r->>'kind', r->>'data', (r->>'t')::bigint, nextval('trip_rev'))
    on conflict (id) do update set kind = excluded.kind, data = excluded.data, t = excluded.t, rev = excluded.rev
      where excluded.t > trip_rows.t;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function trip_check(text), trip_pull(text, bigint), trip_get(text, text), trip_push(text, jsonb) from public, anon, authenticated;
grant execute on function trip_pull(text, bigint), trip_get(text, text), trip_push(text, jsonb) to anon;
