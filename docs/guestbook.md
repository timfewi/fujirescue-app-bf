# The reviewed Fuji guestbook

[Guestbook.sol](../contracts/Guestbook.sol) is an unchanged copy of [Avalanche Team1’s workshop sample](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol) at revision `16aca74d4e7f47719af171a20a0eaec2e583badf`. The source and [upstream README](https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/README.md) identify code samples as [MIT licensed](../contracts/LICENSE). The source has Git blob ID `90d25cfd5257c156f2feedbbf0cab4675883a93e`.

## Prepare a workshop

1. Use a separate test account on Avalanche Fuji C-Chain (43113). Deploy the template through the contract lesson or use an existing deployment of precisely this build. Copy the verified contract address.
2. Set `FUJI_GUESTBOOK_ADDRESS` in `.env.local` at the project root and restart the API. Open the first transaction lesson and choose **Check workshop guestbook**, or request `GET /api/contracts/readiness`. This read works without a wallet.
3. Look for **ready**, the expected address, the block and the entry count. The API checks the chain, configured address, deployed bytecode hash and then `total()`, in that order. Empty or unexpected code stops the check before the counter read. **Misconfigured** calls for checking the network, build or address. **Unavailable** means the Lab could not get reliable data. Recheck later.

The comparison includes compiler metadata. Recompiling the same logic with a different source path or settings can produce a different runtime. A receipt search or a pasted contract address cannot set the destination. An individual learner can explicitly select a verified personal deployment with the same account that deployed it.

## Reproduce the build

[Guestbook.json](../contracts/Guestbook.json) contains the ABI, creation bytecode, compiler settings and Keccak-256 hashes. The compiler is `solc-js 0.8.36+commit.8a079791.Emscripten.clang`. The build uses the source name `Guestbook.sol` with LF line endings, Shanghai EVM and the optimizer enabled for 200 runs. Other compiler settings retain their defaults.

| Bytes | Keccak-256 |
| --- | --- |
| Creation | `0xe01b179052b3af4f29bc61a168fe0405fedec8cb94c286698ceb82de8d675329` |
| Deployed runtime | `0xd98f5997987a87f2a63b39aed6bc1253c19202da2bf04948547748b0c789afed` |

From the repository root, compare the pinned build without rewriting files.

```sh
bun install --frozen-lockfile
git hash-object contracts/Guestbook.sol
bun scripts/compile_guestbook.ts --check
```

The check compiles locally and compares the complete generated JSON byte for byte. It also runs in `bun run check`. To regenerate the JSON for a reviewed template change, run `bun scripts/compile_guestbook.ts` and inspect the diff before changing the workshop deployment.

## Inspect an example call

For a sender of `0x1111111111111111111111111111111111111111`, a verified guestbook at `0x2222222222222222222222222222222222222222` and exact message `ALP-42`, the browser produces the following transaction. Both addresses are illustrative.

```json
{
  "from": "0x1111111111111111111111111111111111111111",
  "to": "0x2222222222222222222222222222222222222222",
  "value": "0x0",
  "data": "0x79d6348d00000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000006414c502d34320000000000000000000000000000000000000000000000000000"
}
```

The builder uses the pinned ABI to encode and decode `sign(string)`, preserving whitespace and checking 1–280 UTF-8 bytes. Deployment uses a separate builder path with the pinned creation bytecode, zero value and no `to` field.

`POST /api/contracts/simulate` accepts the action, sender and, for posts, the public message and optional verified deployment hash. The API reconstructs the transaction independently and sends its public contents to the Fuji RPC. The balance read, simulation and gas estimate use the same height. A creation simulation must return the expected runtime. The browser checks the sender, destination, chain and calldata hash before showing a preview.

The fee estimate multiplies estimated gas by the current gas price. A preview expires 60 seconds after starting simulation. The browser repeats the simulation before opening MetaMask and requires a new review if the estimated fee increased. State and fees can still change. Check the final details in MetaMask.

After creation, `POST /api/contracts/verify` compares the actual transaction, sender, input, chain, value, receipt and block. It requires a successful receipt with a contract address, the expected runtime and a readable counter at the deployment block. If historical data is unavailable, the deployment stays unresolved. Preserve the hash for another read. Publishing a message always needs a separate preview and approval.

## Run the local integration

Install Anvil on your PATH, then run the integration with the project's Python environment.

```sh
uv run --frozen python -m scripts.verify_guestbook
```

The script starts a disposable loopback Anvil with chain ID 43113. It simulates and deploys the pinned build, checks readiness, signs locally and verifies the reviewed transaction and event. It also exercises duplicate and missing entries, wrong text and sender, an empty address and unexpected runtime. No external wallet or testnet transaction is involved. An optional path to a hex creation bytecode file must match the pinned build before the script starts Anvil.
