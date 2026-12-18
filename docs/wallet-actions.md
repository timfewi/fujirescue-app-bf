# Send, swap, stake and call contracts from chat

Open [Fuji Rescue Lab](http://127.0.0.1:5174). Use a separate MetaMask test account on Avalanche Fuji C-Chain (43113). You need test AVAX for fees on writes. Replace each placeholder below with the full public address, including `0x`, without angle brackets.

## Send an asset

Choose **Send tokens** or start a chat with one of these commands:

```text
Send 0.01 AVAX to <recipient>
Send 1 USDC to <recipient>
Send 2.5 <ERC-20 contract> to <recipient>
```

For AVAX and configured token symbols, a complete chat command [previews the transfer](funds.md#send-test-tokens) once your wallet is connected on Fuji. The Lab checks the receipt automatically after submission. In **Wallet → Send AVAX or tokens**, choose **Preview transfer** and then **Track transfer** after submission.

For the **Send tokens** editor or a command with an explicit ERC-20 contract address, follow these steps.

1. Review the asset, amount and recipient in the chat editor. A configured symbol must identify exactly one token. For other tokens enter the contract address. Use decimal amounts; the Lab rejects excess precision rather than rounding. The recipient must differ from the sender and the token contract.
2. Connect MetaMask and switch to Fuji if prompted. Choose **Simulate transaction**. For ERC-20 transfers the Lab checks contract code, token decimals and balance, then simulates `transfer(address,uint256)`. The wallet transaction targets the token contract; the recipient is encoded in the call.
3. Check the full addresses, amount and estimated AVAX fee. **Cancel preview** returns to the editor. **Review in MetaMask** rechecks the transaction before requesting approval.
4. Save the hash. **Check receipt** checks execution and sender. **Verify transfer** compares the expected recipient, amount and asset using the [transfer checker](funds.md). It can only verify amounts for supported tokens. An unlisted ERC-20 can be sent by address but may be reported as unsupported by the checker.

Sending USDC requires an existing USDC balance. It does not exchange AVAX for USDC.

## Swap or stake AVAX

Choose **Swap or stake AVAX** or ask `Discover DEXes on Fuji` to see the available protocols without connecting a wallet. These commands open an editable draft:

```text
Swap 0.01 AVAX to USDC
Exchange 0.01 AVAX for USDC via Pangolin
Swap 0.01 AVAX to USDC on LFJ
Stake 0.01 AVAX
```

Connect MetaMask on Fuji. The amount is **native AVAX attached as EVM transaction value**, plus a separate network fee. Neither action needs an ERC-20 spending approval. Output goes to the connected account.

### Compare swaps

**Compare quotes & simulate** requests direct WAVAX → USDC quotes from [LFJ’s Liquidity Book quoter](https://developers.lfj.gg/deployment-addresses/fuji) and [Pangolin](https://testnet.snowtrace.io/address/0x2D99ABD9008Dc933ff5c0CD271B88309593aB921). The selected router wraps the AVAX. The output is Circle’s Fuji USDC (`0x5425890298aed601595a70AB815c96711a31Bc65`), independent of custom `FUJI_TOKENS` symbols.

**Best output** selects the largest available USDC estimate before gas. Select a specific DEX to require that venue. No quote means no swap on that venue. The router enforces a minimum output with at most 0.5% slippage and a five-minute deadline. Test pool prices can differ greatly from real market prices.

### Liquid staking

**Simulate transaction** calls `depositAVAX()` on [GoGoPool’s Fuji vault](https://github.com/multisig-labs/gogopool/blob/main/deployed/43113-addresses.json) (`0x3F964A0630b429FFB1797f2CE9fd8e5a45C5AD18`). If the wallet’s RPC cannot simulate the deposit or estimate gas, the Lab retries that read on Avalanche’s public Fuji RPC with the same sender, amount and contract call. MetaMask still handles approval and submission.

The preview shows estimated stAVAX shares. The contract does not enforce a minimum share amount. This is a C-Chain liquid staking deposit. P-Chain delegation and withdrawals are outside the chat flow; the protocol may queue withdrawals.

For either action, choose **Review in MetaMask** to recheck the simulation. After approval, **Check receipt** verifies execution and sender. It does not verify the final token amount. Check your wallet for the token balance.

## Call a contract

Choose **Interact with a contract**. Use **Read only** for a query or **Write transaction** for a state change. Enter the function signature from the contract’s ABI and arguments in a JSON array, or use these command patterns:

```text
read <guestbook> total() returns (uint256)
read <token> balanceOf(address) returns (uint256) ["<account>"]
call <counter> set(uint256) [42]
call <guestbook> sign(string) ["Hello Fuji"]
```

- `read` uses the selected account for a simulated call and never submits a transaction. Add `returns (...)` to decode the result; otherwise the card shows raw hex. Integer results are exact decimal strings. `balanceOf` returns base units.
- `call` or `write` prepares a transaction with zero attached AVAX. Review the exact function, arguments and destination. A contract can still change token balances or permissions. Simulation does not establish that the contract is trustworthy.
- Use `[]` for no arguments. Supported arguments are individual addresses, strings, booleans, integers and hex bytes. Quote large integers to preserve precision. Array and tuple arguments, raw calldata and attached AVAX for function calls are not supported.
- The generic editor uses the contract you supply. For workshop deployment checks and matching guestbook events use the [guided lessons](guestbook.md).

## Signing and recovery

The browser builds drafts from your command or editor input. The AI cannot select a destination, submit calldata or sign. Simulation sends the inputs to the connected wallet’s RPC. A write preview is single-use, expires after 60 seconds and requires the same MetaMask session. Changed code, a changed simulation result or an increased fee requires a new preview. MetaMask shows the final fee and handles signing and broadcast.

After submission, ask **“Did it work?”** in the same chat to check the hash. Submission is not confirmation. Chat history is stored in this browser. Reloading closes unsubmitted drafts and never resumes wallet approvals. If the wallet response is uncertain, check MetaMask activity for the original hash before doing anything else. The Lab never retries a send automatically.
