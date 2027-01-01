-- Local test servers only (ci/test_fresh_db_local.sh): "postgres" as Supabase has it: owner of the schema, sees past row rules, not a superuser.
do $$ begin if not exists (select 1 from pg_roles where rolname = 'postgres') then create role postgres; end if; end $$;
alter role postgres login nosuperuser createdb createrole replication bypassrls;
grant anon, authenticated, service_role to postgres with admin option;
grant pg_read_all_data, pg_signal_backend, pg_monitor to postgres;
do $$ declare s text; begin
  execute format('alter database %I owner to postgres', current_database());
  for s in select nspname from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema' loop
    execute format('grant all on schema %I to postgres with grant option', s);
    execute format('grant all on all tables in schema %I to postgres with grant option', s);
    execute format('grant all on all sequences in schema %I to postgres with grant option', s);
    execute format('grant execute on all functions in schema %I to postgres with grant option', s);
  end loop; end $$;
alter schema public owner to postgres;
-- the stand-ins for Supabase's own auth, storage and cron: there, postgres may add rules and triggers to them through an extension this server hasn't got
do $$ declare o text; begin
  for o in select format('alter %s %I.%I owner to postgres', case c.relkind when 'v' then 'view' when 'S' then 'sequence' else 'table' end, n.nspname, c.relname)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p', 'v', 'S') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
       and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype in ('e', 'i', 'a')) loop execute o; end loop;
  for o in select format('alter function %s owner to postgres', p.oid::regprocedure) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and p.prokind = 'f' and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop execute o; end loop;
  for o in select format('alter schema %I owner to postgres', nspname) from pg_namespace where nspname !~ '^pg_' and nspname <> 'information_schema' loop execute o; end loop;
  for o in select format('alter publication %I owner to postgres', pubname) from pg_publication loop execute o; end loop;
end $$;
-- what a new table or function gives the app's roles, as the shim says it for the superuser
-- Supabase grants service_role everything in public by default privileges; mirror that.
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
