// Fixed source name and settings are part of the deployed metadata, hence also the runtime hash.
import solc from "solc";
import { keccak256, stringToHex, type Hex } from "viem";

const source = await Bun.file("contracts/Guestbook.sol").text();
const settings = { optimizer: { enabled: true, runs: 200 }, evmVersion: "shanghai" };
const input = {
  language: "Solidity",
  sources: { "Guestbook.sol": { content: source } },
  settings: {
    ...settings,
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
  },
};
const output = JSON.parse(solc.compile(JSON.stringify(input)));
if (output.errors?.length) throw Error(output.errors.map((e: {formattedMessage: string}) => e.formattedMessage).join("\n"));
const { abi, evm } = output.contracts["Guestbook.sol"].Guestbook;
const creationBytecode: Hex = `0x${evm.bytecode.object}`;
const runtime: Hex = `0x${evm.deployedBytecode.object}`;
const artifact = {
  sourceUrl: "https://github.com/avalancheteam1/workshops/blob/16aca74d4e7f47719af171a20a0eaec2e583badf/workshops/guestbook/assets/Guestbook.sol",
  sourceHash: keccak256(stringToHex(source)),
  compiler: solc.version(),
  settings,
  abi,
  creationBytecode,
  creationHash: keccak256(creationBytecode),
  runtimeHash: keccak256(runtime),
};
const path = "contracts/Guestbook.json";
const json = JSON.stringify(artifact, null, 2) + "\n";
if (Bun.argv.includes("--check")) {
  if (json !== await Bun.file(path).text()) throw Error("Pinned Guestbook.json differs from compiler output");
} else {
  await Bun.write(path, json);
}
console.log("Guestbook runtime", artifact.runtimeHash);
