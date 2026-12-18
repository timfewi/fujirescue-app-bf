import {
  decodeFunctionResult, encodeFunctionData, formatUnits, parseAbi, zeroAddress,
  type Address, type Hex,
} from "viem";

// Fuji C-Chain only. The output is Circle's USDC, not LFJ's separate mock USDC.
export const usdc = "0x5425890298aed601595a70AB815c96711a31Bc65";
const path = ["0xd00ae08403B9bbb9124bB305C09058E32C39A48c", usdc] as const;
const quoter = "0x9A550a522BBaDFB69019b0432800Ed17855A51C3";
const routers = {
  LFJ: "0x18556DA13313f3532c54711497A8FedAC273220E",
  Pangolin: "0x2D99ABD9008Dc933ff5c0CD271B88309593aB921",
} as const;
export const stakingVault = "0x3F964A0630b429FFB1797f2CE9fd8e5a45C5AD18";
export const depositData = encodeFunctionData({
  abi: parseAbi(["function depositAVAX() payable returns (uint256)"]),
  functionName: "depositAVAX",
});

type Venue = keyof typeof routers;
export type SwapDraft = { kind: "swap"; amount: string; venue: Venue | "Best output" };
export type Swap = Readonly<{
  venue: Venue;
  estimates: Readonly<Record<Venue, bigint | undefined>>;
  minimum: bigint;
  deadline: bigint;
  to: Address;
  data: Hex;
}>;
type Call = (to: Address, data: Hex) => Promise<Hex>;

const lfj = parseAbi([
  "struct Quote { address[] route; address[] pairs; uint256[] binSteps; uint8[] versions; uint128[] amounts; uint128[] virtualAmountsWithoutSlippage; uint128[] fees; }",
  "function findBestPathFromAmountIn(address[], uint128) view returns (Quote)",
  "function swapExactNATIVEForTokens(uint256, (uint256[], uint8[], address[]), address, uint256) payable returns (uint256)",
]);
const pangolin = parseAbi([
  "function getAmountsOut(uint256, address[]) view returns (uint256[])",
  "function swapExactAVAXForTokens(uint256, address[], address, uint256) payable returns (uint256[])",
]);

async function quoteLFJ(amount: bigint, call: Call) {
  const functionName = "findBestPathFromAmountIn";
  const data = encodeFunctionData({ abi: lfj, functionName, args: [path, amount] });
  const quote = decodeFunctionResult({ abi: lfj, functionName, data: await call(quoter, data) });
  const { route, pairs, binSteps, versions, amounts } = quote;
  if (route.length !== 2 || !path.every((token, i) => route[i] === token) ||
      pairs.length !== 1 || pairs[0] === zeroAddress || binSteps.length !== 1 ||
      versions.length !== 1 || versions[0] > 3 || amounts.length !== 2 ||
      amounts[0] !== amount || !amounts[1]) return;
  return { output: amounts[1], binSteps, versions };
}

async function quotePangolin(amount: bigint, call: Call) {
  const functionName = "getAmountsOut";
  const data = encodeFunctionData({ abi: pangolin, functionName, args: [amount, path] });
  const amounts = decodeFunctionResult({
    abi: pangolin, functionName, data: await call(routers.Pangolin, data),
  });
  if (amounts.length === 2 && amounts[0] === amount && amounts[1]) return amounts[1];
}

export async function findSwap(
  preference: SwapDraft["venue"], amount: bigint, recipient: Address, deadline: bigint, call: Call,
): Promise<Swap> {
  // An unavailable pool must not hide a working one or override an explicit venue.
  const [book, classic] = await Promise.all([
    quoteLFJ(amount, call).catch(() => undefined),
    quotePangolin(amount, call).catch(() => undefined),
  ]);
  const estimates = Object.freeze({ LFJ: book?.output, Pangolin: classic });
  const venue = preference === "Best output"
    ? (book?.output ?? 0n) >= (classic ?? 0n) ? "LFJ" : "Pangolin"
    : preference;
  const output = estimates[venue];
  if (!output) throw Error(preference === "Best output"
    ? "No direct AVAX → USDC quote on Fuji. Check the network or try a different amount."
    : `No quote from ${venue}. Try another exchange or amount.`);
  // Round the minimum up so the tolerance never exceeds 0.5%, even for tiny trades.
  const minimum = output - output / 200n;
  const data = venue === "LFJ" && book
    ? encodeFunctionData({
        abi: lfj, functionName: "swapExactNATIVEForTokens",
        args: [minimum, [book.binSteps, book.versions, path], recipient, deadline],
      })
    : encodeFunctionData({
        abi: pangolin, functionName: "swapExactAVAXForTokens",
        args: [minimum, path, recipient, deadline],
      });
  return Object.freeze({ venue, estimates, minimum, deadline, to: routers[venue], data });
}

export function swapOutput(swap: Swap, amount: bigint, data: Hex) {
  if (swap.venue === "Pangolin") {
    const amounts = decodeFunctionResult({ abi: pangolin, functionName: "swapExactAVAXForTokens", data });
    if (amounts.length === 2 && amounts[0] === amount && amounts[1] === swap.estimates.Pangolin)
      return formatUnits(amounts[1], 6);
  } else if (data.length === 66 && BigInt(data) === swap.estimates.LFJ) {
    return formatUnits(BigInt(data), 6);
  }
  throw Error("The simulated swap differs from the quote. Refresh or try another exchange.");
}
