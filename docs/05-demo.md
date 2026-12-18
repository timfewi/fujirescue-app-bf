# 05 · Demo

[Overview](README.md) · [Checks](04-agent-and-fuji.md) · [Eligibility](02-rules.md)

## Plan A · 90-second rehearsal

Use two real, successful Fuji transactions to the same guestbook with different public messages. Fix task A and its block range in advance. Keep hash B ready.

| Time | Show and say |
|---|---|
| 0–25 s | Show the entry. “My message is on the wall, but the transaction link is missing. Do I need to sign again?” Disclose any simulated link failure. |
| 25–58 s | Search for A without supplying its hash. Show Grok’s tool calls and open the receipt in the explorer. “The contract and message match. No second signature needed.” |
| 58–90 s | Let a judge enter hash B for the same task. “Both succeeded. What’s different?” Compare the messages. Only A matches. |

If multiple entries match, ask for the hash. If a service fails, show the uncertainty and label any recording as a previous run of the competition build.

## Plan B

Show only the readiness check. Switch from a working guestbook to an address without code. Grok should stop before calling `total()` and explain which setting to fix.
