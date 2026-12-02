# Provider registry and review notes

Reviewed primary documentation on December 1, 2026 while preparing this prebuild. Documentation discovery is not a successful live integration test. Verify endpoint/auth/field changes on the target machine.

| Provider | Implementation | Primary reference |
| --- | --- | --- |
| Coinbase | Advanced public candles and public product book, BTC-USD/ETH-USD | https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles |
| Coinbase official SDK reference | Public endpoint mapping cross-check | https://coinbase.github.io/coinbase-advanced-py/coinbase.rest.html |
| Polymarket | Gamma metadata and legacy market WS observational feed | https://docs.polymarket.com/market-data/realtime-data |
| Deribit | Currency option summaries plus per-instrument ticker greeks | https://docs.deribit.com/api-reference/market-data/public-ticker |
| Ethereum | JSON-RPC chain ID, finalized head, log scan and block verification | https://ethereum.org/en/developers/apis/json-rpc/ |
| OpenAI | Official Python SDK; user-configured compatible model | https://github.com/openai/openai-python |
| Anthropic | Official Python SDK; user-configured compatible model | https://github.com/anthropics/anthropic-sdk-python |
| Stripe | Official Python SDK, signed webhook body verification, test-only key enforcement | https://docs.stripe.com/webhooks |

The Polymarket documentation URL in the source PDF redirected to a newer realtime documentation page during review. Its old December 2026 rate-limit assertion is not a reliable fixed implementation contract. The connector is deliberately conservative about REST polling, but schema/protocol compatibility remains a live-test task.

Deribit summary OI/IV alone is insufficient for signed 25-delta skew; the implementation requests ticker greeks. OI concentration alone is not a dealer-gamma map. Public access does not establish commercial data rights.

Token-price ceilings are supplied by the operator, never hardcoded to guessed current prices. Account-side provider budgets remain necessary. No API keys or paid calls were used during this prebuild.
