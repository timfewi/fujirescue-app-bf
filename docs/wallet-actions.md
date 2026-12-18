# Send tokens and call contracts from chat

Open [Fuji Rescue Lab](http://127.0.0.1:5174). Use a separate MetaMask test account on Avalanche Fuji C-Chain (43113). You need test AVAX for fees on writes. Replace each placeholder below with the full public address, including `0x`, without angle brackets.

## Send an asset

Choose **Send tokens** or start a chat with one of these commands:

```text
Send 0.01 AVAX to <recipient>
Send 1 USDC to <recipient>
Send 2.5 <ERC-20 contract> to <recipient>
```

For AVAX and configured tokens, **Wallet → Send AVAX or tokens** uses the same checks as chat. Choose **Preview transfer** there and **Track transfer** after submission.

1. Review the asset, amount and recipient in the chat editor. A configured symbol must identify exactly one token. For other tokens enter the contract address. Use decimal amounts; the Lab rejects excess precision rather than rounding. The recipient must differ from the sender and the token contract.
2. Connect MetaMask and switch to Fuji if prompted. Choose **Simulate transaction**. For ERC-20 transfers the Lab checks contract code, token decimals and balance, then simulates `transfer(address,uint256)`. The wallet transaction targets the token contract; the recipient is encoded in the call.
3. Check the full addresses, amount and estimated AVAX fee. **Cancel preview** returns to the editor. **Review in MetaMask** rechecks the transaction before requesting approval.
4. Save the hash. **Check receipt** checks execution and sender. **Verify transfer** compares the expected recipient, amount and asset using the [transfer checker](funds.md). It can only verify amounts for supported tokens. An unlisted ERC-20 can be sent by address but may be reported as unsupported by the checker.

Sending USDC requires an existing USDC balance. It does not exchange AVAX for USDC.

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

After submission, ask **“Did it work?”** in the same chat to check the hash. Submission is not confirmation. Chats clear on reload. If the wallet response is uncertain, check MetaMask activity for the original hash before doing anything else. The Lab never retries a send automatically.
