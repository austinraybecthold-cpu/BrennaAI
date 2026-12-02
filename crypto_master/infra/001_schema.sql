CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE users (
 user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, totp_secret text, mfa_enabled boolean NOT NULL DEFAULT false,
 tier text NOT NULL DEFAULT 'observer' CHECK (tier IN ('observer','pro','desk')),
 role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
 stripe_customer_id text UNIQUE, subscription_id text UNIQUE,
 subscription_status text NOT NULL DEFAULT 'inactive', grace_until timestamptz,
 billing_event_at bigint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE legal_acceptances (
 acceptance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 tos_version text NOT NULL, risk_version text NOT NULL, ip_hash char(64) NOT NULL,
 accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE market_candles (
 symbol text NOT NULL CHECK(symbol IN ('BTC/USD','ETH/USD')), timeframe text NOT NULL,
 ts_utc timestamptz NOT NULL, available_at timestamptz NOT NULL, ingested_at timestamptz NOT NULL DEFAULT now(),
 open numeric NOT NULL CHECK(open>0), high numeric NOT NULL, low numeric NOT NULL,
 close numeric NOT NULL CHECK(close>0), volume numeric NOT NULL CHECK(volume>=0),
 PRIMARY KEY(symbol,timeframe,ts_utc), CHECK(high>=GREATEST(open,close)), CHECK(low<=LEAST(open,close))
);
SELECT create_hypertable('market_candles','ts_utc',if_not_exists=>true);
ALTER TABLE market_candles SET(timescaledb.compress,timescaledb.compress_segmentby='symbol,timeframe');
SELECT add_compression_policy('market_candles',INTERVAL '7 days',if_not_exists=>true);
CREATE TABLE feed_observations (
 record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), feed text NOT NULL, source_key text NOT NULL,
 ts_utc timestamptz NOT NULL, available_at timestamptz NOT NULL,
 ingested_at timestamptz NOT NULL DEFAULT now(), payload jsonb NOT NULL,
 UNIQUE(feed,source_key)
);
CREATE TABLE books (
 symbol text PRIMARY KEY, ts_utc timestamptz NOT NULL, bid numeric NOT NULL, ask numeric NOT NULL,
 bid_size numeric NOT NULL, ask_size numeric NOT NULL, CHECK(ask>bid)
);
CREATE TABLE polymarket_shocks (
 market_id text NOT NULL, ts_utc timestamptz NOT NULL, ingested_at timestamptz NOT NULL DEFAULT now(),
 question text NOT NULL, prob_before numeric, prob_after numeric NOT NULL,
 delta_15m numeric, volume_usd numeric, is_shock_alert boolean NOT NULL DEFAULT false,
 PRIMARY KEY(market_id,ts_utc)
);
SELECT create_hypertable('polymarket_shocks','ts_utc',if_not_exists=>true);
ALTER TABLE polymarket_shocks SET(timescaledb.compress,timescaledb.compress_segmentby='market_id');
SELECT add_compression_policy('polymarket_shocks',INTERVAL '7 days',if_not_exists=>true);
CREATE TABLE volatility_surface_snapshots (
 snapshot_id uuid NOT NULL DEFAULT gen_random_uuid(), asset text NOT NULL, ts_utc timestamptz NOT NULL,
 ingested_at timestamptz NOT NULL DEFAULT now(), skew_25d numeric, oi_strike_proxy numeric,
 put_call_oi_ratio numeric, payload jsonb NOT NULL, PRIMARY KEY(asset,ts_utc,snapshot_id)
);
SELECT create_hypertable('volatility_surface_snapshots','ts_utc',if_not_exists=>true);
ALTER TABLE volatility_surface_snapshots SET(timescaledb.compress,timescaledb.compress_segmentby='asset');
SELECT add_compression_policy('volatility_surface_snapshots',INTERVAL '7 days',if_not_exists=>true);
CREATE TABLE stablecoin_flows (
 flow_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), chain_id integer NOT NULL DEFAULT 1,
 tx_hash text NOT NULL, log_index integer NOT NULL, block_number bigint NOT NULL,
 block_hash text NOT NULL, ts_utc timestamptz NOT NULL, ingested_at timestamptz NOT NULL DEFAULT now(),
 token text NOT NULL, amount numeric NOT NULL, direction text NOT NULL,
 exchange_netflow_usd numeric, UNIQUE(chain_id,tx_hash,log_index)
);
CREATE TABLE signal_receipts (
 sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE, receipt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid REFERENCES users, public boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), envelope jsonb NOT NULL,
 prev_hash char(64) NOT NULL, sha256_hash char(64) NOT NULL UNIQUE
);
CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append-only table'; END; $$;
CREATE TRIGGER receipts_immutable BEFORE UPDATE OR DELETE ON signal_receipts FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER legal_immutable BEFORE UPDATE OR DELETE ON legal_acceptances FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TABLE paper_accounts (
 tenant_id uuid PRIMARY KEY REFERENCES users, cash numeric NOT NULL DEFAULT 10000 CHECK(cash>=0),
 start_of_day_equity numeric NOT NULL DEFAULT 10000, equity_day date NOT NULL DEFAULT current_date,
 positions jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE paper_orders (
 order_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 idempotency_key text NOT NULL, request_hash char(64) NOT NULL, symbol text NOT NULL, side text NOT NULL,
 qty numeric NOT NULL CHECK(qty>0), limit_price numeric NOT NULL, fill_qty numeric NOT NULL DEFAULT 0,
 fill_price numeric, fee numeric NOT NULL DEFAULT 0, risk_status text NOT NULL, reject_reason jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,idempotency_key)
);
CREATE TABLE war_room_sessions (
 session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 prompt text NOT NULL, agent_transcript jsonb NOT NULL, cited_record_ids jsonb NOT NULL,
 total_tokens integer NOT NULL DEFAULT 0, cost_usd numeric, mode text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE replay_runs (
 run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 strategy text NOT NULL, input_hash char(64) NOT NULL, parameters jsonb NOT NULL,
 report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE model_registry (
 model_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 version text NOT NULL, artifact_hash char(64) NOT NULL, evaluation jsonb NOT NULL,
 accepted boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE user_watchlists (
 tenant_id uuid NOT NULL REFERENCES users, symbol text NOT NULL, PRIMARY KEY(tenant_id,symbol)
);
CREATE TABLE audit_events (
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES users,
 event_type text NOT NULL, payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TABLE webhook_events (
 event_id text PRIMARY KEY, event_type text NOT NULL, processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE feed_checkpoints (feed text PRIMARY KEY, checkpoint bigint NOT NULL);
CREATE MATERIALIZED VIEW candles_5m WITH(timescaledb.continuous) AS
 SELECT symbol,time_bucket(INTERVAL '5 minutes',ts_utc) AS bucket,
 first(open,ts_utc) AS open,max(high) AS high,min(low) AS low,last(close,ts_utc) AS close,sum(volume) AS volume
 FROM market_candles WHERE timeframe='ONE_MINUTE' GROUP BY symbol,bucket WITH NO DATA;
SELECT add_continuous_aggregate_policy('candles_5m', start_offset=>INTERVAL '30 days',end_offset=>INTERVAL '5 minutes',schedule_interval=>INTERVAL '1 minute');
CREATE MATERIALIZED VIEW candles_1h WITH(timescaledb.continuous) AS
 SELECT symbol,time_bucket(INTERVAL '1 hour',ts_utc) AS bucket,
 first(open,ts_utc) AS open,max(high) AS high,min(low) AS low,last(close,ts_utc) AS close,sum(volume) AS volume
 FROM market_candles WHERE timeframe='ONE_MINUTE' GROUP BY symbol,bucket WITH NO DATA;
SELECT add_continuous_aggregate_policy('candles_1h',start_offset=>INTERVAL '180 days',end_offset=>INTERVAL '1 hour',schedule_interval=>INTERVAL '5 minutes');
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['legal_acceptances','paper_accounts','paper_orders','war_room_sessions','replay_runs','model_registry','user_watchlists','audit_events'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = nullif(current_setting(''app.current_tenant_id'',true),)::uuid) WITH CHECK (tenant_id = nullif(current_setting(app.current_tenant_id,true),)::uuid)',t);
 END LOOP;
END $$;
-- Application role is created by bootstrap_roles.py; never use the owner/superuser as runtime role.
