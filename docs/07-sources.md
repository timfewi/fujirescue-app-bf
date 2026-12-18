# 07 · Sources and limits

[Overview](README.md) · Public sources reviewed on 18 December 2026. Confirm required fields in the signed-in submission form.

## Event

- [Team1 rules and scoring](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) and [Luma schedule](https://luma.com/spacexai-vienna) cover timing, prizes and eligibility. Neither guarantees approval of prior work or a 90-second pitch.
- [Builder Kit](https://hub.team1.network/start) describes submission versions and project links. [Cascade](https://cascade.team1.network/) and [Crypto Club Vienna](https://cryptoclubvienna.com/) provide community context. No pilot is confirmed.

## Missing transaction links

- The [Team1 guide](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/en/README.md#L84-L96) reports a 100-block public Fuji RPC limit per `eth_getLogs` request on 9 December 2026. It suggests another RPC or Snowtrace.
- The [reference app](https://github.com/ahmedali8/avalancheteam1-builders-brunch-workshops/blob/4735d3486d2446ea8db8d4988649b7ae466d9550/packages/guestbook/app/app/components/Feed.tsx#L7-L67) reads entries via `getEntries(0, 50)` and separately searches `Signed` from `tip − 2000` to `latest` (2,001 blocks at a fixed tip). Its comment cites 2,048 blocks. Neither limit is a protocol guarantee.
- [Guestbook.sol](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol#L30-L55) accepts 1–280 bytes. `Signed` contains the signer, message and timestamp. The transaction hash comes from log metadata.

Earlier team tests reported failure at 2,000 blocks and success at 100. The [Lab](../README.md) also reports HTTP 429. These observations were not retested for this guide. Older entries can fall outside the search range even when RPC works.

## Technical references

- [Fuji C-Chain](https://build.avax.network/docs/primary-network) · `43113` · `https://api.avax-test.network/ext/bc/C/rpc` · [Explorer](https://explorer-test.avax.network/c-chain)
- [JSON-RPC receipts](https://ethereum.org/developers/docs/apis/json-rpc/#eth-gettransactionreceipt) define receipt fields and missing results.
- [Grok function calling](https://docs.x.ai/developers/tools/function-calling) lets the model request tools that the application executes.
