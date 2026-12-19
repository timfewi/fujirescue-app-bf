# Find funds on Fuji

Open **Balances & transfers**. Paste a public address or choose **Use connected account**. These checks do not request signatures. The selected address can differ from your connected account. Never enter private keys or recovery phrases.

| Question | Choose | What happens |
| --- | --- | --- |
| Can I pay for gas? | **Check my balance** | The public Fuji RPC receives the address. It reads AVAX and each configured token at one block. Tokens can be present with zero AVAX. Use the [Fuji faucet](https://build.avax.network/console/primary-network/faucet) for test gas. Even with AVAX, compare the fee estimate before signing. |
| Where did a transfer go? | **Track a transfer** | Send the transaction link, expected recipient and token when asked. Include the amount with the token, such as `0.1 AVAX`, or choose **Compare amount** later. The public RPC receives the hash. An omitted amount leaves the amount comparison open. |
| I have no hash | **Recent activity** | The Avalanche Data API receives the address. Choose **Check this transfer** to check a candidate hash and asset. For outgoing transfers, reply with the expected recipient. Compare the recipient, contract and amount independently with the sender. |

## Send test tokens

Use a dedicated MetaMask test account on **Avalanche Fuji C-Chain (43113)**. You need test AVAX for fees even when sending an ERC-20. The default token is Fuji USDC. The host can configure up to eight contracts with `FUJI_TOKENS`. Tokens found through **Recent activity** do not become available for sending automatically.

1. Type `Send 0.1 AVAX to` or `Send 1 USDC to` followed by the full recipient address. The chat also accepts German commands and a decimal comma. To fill out the fields yourself, choose **Send AVAX or tokens** under **Balances & transfers** or in the connected wallet menu.
2. Connect MetaMask and switch to Fuji if prompted. A complete command starts a read-only preview through the wallet. For a partial request, fill in the missing fields and choose **Preview transfer**. If multiple assets share a symbol, choose the exact contract.
3. Check both addresses, the amount, token contract and estimated fee. Use **Edit transfer** to correct any detail. A preview expires after one minute. An account or network change also requires a fresh preview.
4. Choose **Review in MetaMask**. The Lab checks balances, simulation and fees again. Verify the network, recipient, amount and final fee in MetaMask before approving. ERC-20 transfers call the configured contract’s `transfer` function directly and require no spending allowance.
5. Save the transaction ID. The Lab checks the receipt and compares the sender, recipient, asset and amount against your preview. The check continues if you switch chats. Choose **Stop monitoring** to stop checking or **Track transfer** to inspect the receipt.

The browser prepares the draft locally. Neither the draft nor automatic receipt checks use OpenRouter. The wallet’s RPC receives simulation data. After submission the Lab sends the hash, expected recipient, asset and amount to `/api/transfer` for verification against Fuji.

When session storage is available, **Wallet** retains the latest attempt’s public details across reloads in the same tab. Reloading never resubmits a transfer. If no hash came back, check **MetaMask → Activity** for the original transaction before continuing. **Do not send again while the result is unclear.**

## Wallet health check

Choose **Balances & transfers → Wallet health check** and provide a public address, or open the connected wallet menu and select **Wallet health check**. Connecting by itself starts no check. The Lab runs this read-only workflow locally, even when OpenRouter is enabled.

1. The Lab reads balances through Fuji RPC and samples activity through the Avalanche Data API in parallel. Each service receives the address. If it matches the connected account, the card also shows the MetaMask network at the start of the check. Reads always target Fuji.
2. The card distinguishes zero test AVAX from unavailable data. A positive balance does not guarantee enough gas for a specific action. Compare the simulated fee before signing.
3. If the index responds successfully and exactly one outgoing transaction occupies the newest outgoing block in the sample, the Lab checks its hash and sender against Fuji RPC. Incoming transactions are excluded. Incomplete index responses and ties leave selection to the user. **Recent activity** lets you choose a hash manually.
4. Open **Snapshot details** for the full address, available token balances, block and index time. **Refresh health check** repeats the reads for that address. The sample may omit newer transactions. A confirmed receipt proves execution, not the intended outcome.

For transfers, **Intent vs. reality** compares one observed movement with the expected asset, recipient and optional amount. With multiple movements, inspect **Transfer details**. The Lab never pools fields across different events to establish a match.

## Direct checks

The server fixes the [Fuji C-Chain RPC](https://build.avax.network/docs/primary-network) at `https://api.avax-test.network/ext/bc/C/rpc` and checks chain ID 43113 before sending queries. The local API accepts JSON requests. See [interactive schemas](http://127.0.0.1:8010/docs) when running the Lab.

- `POST /api/balances` takes `address`. Amounts are decimal strings, including `"0"`. An empty contract response is unsupported. A failed read has no amount. Other successful reads remain visible. HTTP 429 pauses reads according to the provider’s retry interval or 60 seconds by default.
- `POST /api/transfer` takes `address` (expected recipient), `tx_hash`, `asset` (default `AVAX`, otherwise the ERC-20 contract) and optional `amount` (e.g. `"1.25"`). The check compares transaction, receipt, block and execution status. Direct AVAX uses the sender, destination and transaction value. For a known token, one `Transfer` event from the expected contract must match. Multiple events are listed separately. Matching a symbol is insufficient. Unsupported contracts show raw event units. Missing receipts stay unresolved or pending.
- Movements are historical. Run a fresh balance check for the current snapshot. The checker cannot infer ownership, trace internal AVAX transfers or recover assets.

### Configure known ERC-20 contracts

By default the Lab uses [Circle’s Fuji test USDC](https://developers.circle.com/stablecoins/usdc-contract-addresses) with six decimal places, verified via `decimals()` on December 18, 2026. To replace the list, add a JSON array to `.env.local` and restart the API.

```dotenv
FUJI_TOKENS='[{"address":"0x5425890298aed601595a70AB815c96711a31Bc65","symbol":"USDC","decimals":6}]'
```

Choose up to eight distinct Fuji contracts, a display symbol of 1–24 characters and an integer decimal count of 0–255. Verify these values with the issuer. A wrong decimal count changes displayed amounts and comparisons. An empty array disables token checks. A blank or missing variable uses the default. `GET /api/tokens` returns the public configuration. Discovery never adds trusted tokens.

## Indexed coverage and quotas

On December 18, 2026 a direct read of the [chain record](https://data-api.avax.network/v1/chains/43113) reported a healthy testnet EVM chain. Public v1 [ERC-20 balances](https://build.avax.network/docs/api-reference/data-api/evm-balances/listErc20Balances) and [transactions](https://build.avax.network/docs/api-reference/data-api/evm-transactions/listTransactions) both returned paginated Fuji data. The v2 transaction route returned HTTP 500 for two sample addresses during evaluation. The Lab uses v1.

`POST /api/discover` takes `address`. It calls `https://data-api.avax.network/v1/chains/43113/addresses/{address}/` with `balances:listErc20` and `transactions`. Each route gets at most two ten-item pages by passing `nextPageToken` as `pageToken`. Duplicate contracts and movements are collapsed by contract address and transaction hash plus log index, respectively. Requests stop on throttling or errors. Manual RPC checks remain available.

The [published rate limits](https://build.avax.network/docs/api-reference/data-api/rate-limits) list 6,000 compute units per minute and 1,200,000 per day without authentication. Each page costs 20 units, up to 80 per discovery. The Lab uses no Data API credential. Avalanche has disabled new keys and announced a January 15, 2027 cutoff for existing keys. Recheck limits before a large workshop.

Discovery lists transactions sent by or directly to the requested address, including failed attempts and zero-value calls. Each hash appears once. **Check receipt** verifies execution against Fuji RPC.

Discovery also shows token contracts and nonzero direct AVAX and ERC-20 transfer leads from recent successful transactions. It inspects up to ten token transfers per transaction. Spam filtering, indexing delay and pagination can hide assets. The query time and block timestamps help judge freshness. A warning marks the newest displayed transfer when it is over 24 hours old. This sample cannot establish a full portfolio or a zero balance. Treat all indexed token names, decimals and amounts as unverified. Only the RPC check can confirm a transfer against the supported rules.
