-- Apply using the migration owner, never the runtime application role.
CREATE SCHEMA IF NOT EXISTS research33;
CREATE TABLE research33.tenant_heads (
 tenant text PRIMARY KEY, sequence bigint NOT NULL DEFAULT 0,
 hash text NOT NULL DEFAULT repeat('0',64)
);
CREATE TABLE research33.events (
 tenant text NOT NULL REFERENCES research33.tenant_heads(tenant), sequence bigint NOT NULL,
 stream text NOT NULL, version bigint NOT NULL, actor text NOT NULL, kind text NOT NULL,
 recorded_at text NOT NULL, data text NOT NULL, previous text NOT NULL, hash text NOT NULL,
 PRIMARY KEY(tenant,sequence), UNIQUE(tenant,stream,version), UNIQUE(tenant,hash),
 CHECK(jsonb_typeof(data::jsonb)='object'), CHECK(length(hash)=64), CHECK(length(previous)=64)
);
CREATE FUNCTION research33.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append-only research events'; END; $$;
CREATE TRIGGER immutable_update BEFORE UPDATE OR DELETE ON research33.events
 FOR EACH ROW EXECUTE FUNCTION research33.reject_mutation();
ALTER TABLE research33.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE research33.events FORCE ROW LEVEL SECURITY;
ALTER TABLE research33.tenant_heads ENABLE ROW LEVEL SECURITY;
ALTER TABLE research33.tenant_heads FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_events ON research33.events
 USING(tenant=nullif(current_setting('app.current_tenant_id',true),''))
 WITH CHECK(tenant=nullif(current_setting('app.current_tenant_id',true),''));
CREATE POLICY tenant_heads ON research33.tenant_heads
 USING(tenant=nullif(current_setting('app.current_tenant_id',true),''))
 WITH CHECK(tenant=nullif(current_setting('app.current_tenant_id',true),''));
GRANT USAGE ON SCHEMA research33 TO brenna_app;
GRANT SELECT,INSERT ON research33.events TO brenna_app;
GRANT SELECT,INSERT,UPDATE ON research33.tenant_heads TO brenna_app;
-- Migrate SQLite events using the supplied CLI after verifying both chains.
-- Production multi-user role/identity verification remains mandatory.
