# 02 · Eligibility and submission

[Overview](README.md) · [Team1 rules](https://hub.team1.network/events/grok-build-hackathon-vienna-3o0w) · [Event](https://luma.com/spacexai-vienna)

Teams of 1–4 lock at noon. The form opens at 10:00, but development runs **12:00–18:00 CET**. Submit a working prototype with meaningful Avalanche integration and an AI agent.

> The core functionality must be developed during the hackathon. Existing libraries, frameworks, and APIs may be used.

## Before building

Tell Team1 the [Lab](../README.md) already finds Fuji receipts, matches entries and optionally uses Grok. Ask whether an independently built workshop verifier is eligible. Record their answer, conditions and the actual start time.

- **Plan A requires explicit approval.** Build the [task verifier](04-agent-and-fuji.md) from scratch.
- **If declined or unclear, use Plan B.** Grok asks which deployment the class expects, checks Fuji and contract code, then reads `total()` only if code exists. Flag an empty address and leave RPC failures unresolved. A readable counter proves neither contract identity nor write access. Confirm any remaining eligibility questions before submitting.

## Submission checklist

- [ ] Use a separate workspace. Reuse no Lab code, prompts, tests, assets or services.
- [ ] Document setup, dependencies, third-party contracts, prior work, new work and limitations. Keep secrets and personal data private.
- [ ] Save incremental commits, Fuji evidence, two Grok tool traces and test results. Timestamps alone cannot prove authorship.
- [ ] Assign one submitter. Check required fields, prize tracks and judge access to the repository and demo.
- [ ] Submit by **17:30**, verify the saved version and retain confirmation. Stop at **18:00** and present the submitted build.
