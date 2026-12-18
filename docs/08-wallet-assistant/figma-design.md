# Fuji Rescue · Figma design brief

**Design direction: Red Summit.** Make the search feel like following a flare across a dark mountain ridge. When the signal lands, the student should be able to answer one question in five seconds: **“Do I need to sign again?”**

[Open the 1440 × 900 SVG](figma-rescue.svg) · [Product roadmap](README.md) · [Issue briefs](issues.md) · [90-second demo](../05-demo.md)

![Desktop concept: an Avalanche-red sun behind a faceted peak, a verified entry and two successful receipts with different messages.](figma-rescue.svg)

This is the **reveal** screen. Both receipts, block numbers and tool paths are illustrative. Keep **Simulation** visible throughout the prototype. The current Lab is read-only; the wallet and deployment flows below are planned product screens.

## Paste into Figma as the starting prompt

```text
Design a responsive web app called Fuji Rescue for a student's first Avalanche
Fuji workshop. Create an interactive product, starting at “Do I need to sign
again?” The user can check a public message or transaction hash without a wallet.

Use the attached Red Summit reference as the visual anchor. Near-black canvas,
huge white Manrope headlines, red punctuation, precise JetBrains Mono evidence.
On the right, draw a vermilion sun, angular mountain planes, thin contour lines
and a white search beacon. On the left, put the answer and one primary action.
Keep the top bar slim: Fuji Rescue, Read only, Avalanche Fuji 43113, Simulation,
Reset. No token prices, decorative graphs, floating coins or chat-first layout.

Build these connected frames: Ask → Search events → Match → Compare → Inspect.
In Compare, show two equally sized receipts from the same guestbook. Both have
green “Succeeded” checks. A reads WIEN-17 and matches. B reads WIEN-71 and does
not. Highlight only the differing digits. Keep the requested WIEN-17 visible.
Show “Entry found. No need to sign again.” only after verification. Include
separate ambiguous, reverted and unavailable states. Never offer a retry
transaction in response to missing evidence.

Create desktop 1440×900 and mobile 390×844 frames, reusable Auto Layout
components, color variables and a reduced-motion path. Build a separate
product flow for funds, MetaMask review, first post and contract deployment.
All prototype interactions are simulated. No live wallet requests.
```

## Art direction and layout

Use the [reference SVG](figma-rescue.svg) as a placed guide. Keep the `Alpine-landscape` group as vector artwork. Rebuild the text, controls and receipts as editable components so real hashes and longer translations can reflow. Use the existing [Fuji Rescue mark](../../web/public/mark.svg) for the app. For network identification, use the [Avalanche brand kit](https://support.avax.network/en/articles/4132288-avalanche-brand-media-kit) without modifying its artwork. The colors below are **product tokens** from the [Lab theme](../../web/src/style.css).

| Variable | Value | Use |
|---|---|---|
| `surface/canvas` · `surface/panel` | `#070709` · `#131316` | Background and flat receipt surfaces |
| `text/primary` · `text/secondary` | `#FFFFFF` · `#A7A7AE` | Decisions and supporting text |
| `action/primary` | `#FF5058` | One filled action with near-black text, focus ring, headline period |
| `evidence/verified` | `#8BE4B5` | Successful execution or a separately verified match |
| `evidence/check` | `#FFB96B` | Mismatch, uncertainty or a question for the learner |
| `line/divider` | `#2A2A2F` | Decorative rules; use a stronger edge for interactive controls |

| Text style | Desktop | Mobile |
|---|---|---|
| Verdict · Manrope 800 | 88/96, −4 px tracking | 44/48, −1.5 px |
| Section · Manrope 800 | 32/40 | 24/30 |
| Body · Manrope 550 | 18/28 | 16/24 |
| Message · JetBrains Mono 700 | 52/64 | 32/40 |
| Evidence · JetBrains Mono 500 | 15/22 | 14/20 |

- **Desktop:** 12 columns, 80 px margins, 24 px gutters. Header 80 px. Hero ends at y=454. Left: decision, next step, actions. Right: illustration bleeding to the edge. Two 628 px tickets sit below with aligned messages, a perforation rule and event links. Keep both messages visible at 1280 × 720 by shrinking the hero first.
- **Mobile:** Four columns, 20 px margins, 12 px gutters. Fold the ridge into a 112 px strip. On Compare, replace it with a compact target row and stack the two message rows immediately below. Both differences must fit before scrolling. Expand evidence into a full-height sheet. Wrap full addresses; keep copy controls reachable.
- **Rhythm:** 8 px spacing steps, 12 px control radius, 18 px ticket radius. Buttons hug their labels with 20 px horizontal padding and a 12 px icon gap. Minimum 44 px hit areas. Keep all evidence on opaque surfaces.

## Prototype 1 · The workshop reveal

Follow the [strategy](../01-strategie.md) and [verification rules](../04-agent-und-fuji.md). Pin the expected message and guestbook independently of either receipt. The second lookup must keep the original target.

| Frame | What the audience sees | Interaction |
|---|---|---|
| `01 Ask` | **Do I need to sign again?** “My message is on the wall, but the link is missing.” Expected `WIEN-17`, workshop guestbook, empty hash. | **Find my entry** starts a bounded search. Pasting a hash skips the search. |
| `02 Search` | A beacon follows the ridge. Below: **Search events → Check receipt** with the actual range and candidate count in the live product. | One candidate opens verification. Two stop at **Which entry is yours?** Ask for a hash or public sender. |
| `03 Match` | **Entry found. No need to sign again.** Show the exact `Signed` message and block. | **Compare another receipt** opens a hash field. Use sample B for the prototype. |
| `04 Compare` | Ask **Both succeeded. Which one matches?** First hide the match labels and digit colors. | Select A or B to reveal the reference layout. A wrong answer gets “Compare the last two digits.” The selection never changes the verdict. |
| `05 Inspect` | Show chain, contract, sender, block, hash, event source, timestamp and exact message. Separate **Execution** from **Task match**. | **View event** opens the selected receipt. Return preserves the comparison. Offer explorer links only for genuine live data. |
| `06 Unresolved` | **We can’t confirm this yet.** Say whether the range was incomplete, the receipt is missing, or the provider is unavailable. | **Check status** repeats a read. For a confirmed revert, show **This attempt failed** and **Review input** instead. |

**Motion:** Use one 600 ms sweep on the simulated ridge, a 180 ms beacon settle and a 160 ms digit highlight. A hash lookup cuts directly to the receipt. Stop motion on errors. With reduced motion, show the same steps statically. Mountain height is decorative. Never use animation as a progress estimate or proof.

**Agent trace:** A collapsible strip shows only tools used and their short results. Distinguish Grok, local and fallback modes. A fixed sequence is acceptable only in a clearly labeled prototype. For the [alternative facilitator demo](../02-regeln.md), use a separate start frame: **Can my class start?** → Fuji → contract code → `total()`. Stop if code is missing.

## Prototype 2 · The full assistant

Create a separate **Workshop** start point. Use four plain-language tasks: **Check a receipt**, **Find my funds**, **Make my first post**, **Deploy a guestbook**. Reuse the verdict layout; shrink the artwork while the user is reviewing amounts or signing.

| Screen / issue | Required interaction and edge state |
|---|---|
| Wallet · #1 | Separate **Address being checked** from **Connected account**. Show declined access, missing extension and wrong network. A pasted address still works for reads. |
| Rescue and Grok · #2, #6 | Show the missing input, consent choice and reasoning evidence. For an unknown cause say “We can’t tell why from this receipt.” |
| Funds · #3–5 | Show native AVAX, tokens, last checked block and recent transfers. Example: **Tokens found. No AVAX for gas.** Distinguish zero from unavailable. Open transfer details to compare recipient, asset and amount. |
| First post · #8–11 | Compose → UTF-8 byte counter → simulation → review → wallet handoff → pending → confirmed event. Show full sender, contract, function, permanent text, zero value and estimated fee. A changed input invalidates the preview. |
| Contract · #7, #12 | Preview reviewed source and compiler settings, estimate creation fee, then a separate approval. Show the verified new address and counter. **Write first entry** starts a fresh review. |

**Wallet handoff:** The app button says **Review in MetaMask**. Show an external-wallet placeholder with prototype branches for approve and decline. Never imitate a wallet password screen. A declined request returns to the draft; an uncertain submission offers a status check, never an automatic resend.

## Figma handoff and review

1. Organize pages as `00 Cover`, `01 Foundations`, `02 Components`, `03 Rescue`, `04 Workshop`, `05 Mobile & edge cases`. Name starting points **Jury · 90 sec** and **Student · Guided**.
2. Build variants for `Receipt/Execution` and `Receipt/TaskMatch` independently. Add `Source`, `AgentTrace`, `WalletState`, `EvidenceRow`, `TransactionReview` and `Button` components. Include focus, disabled, busy and error states where applicable.
3. Check keyboard order, visible focus, 4.5:1 body contrast and 3:1 control contrast. Use words and icons alongside color. Test a long hash, a 280-byte message and a narrow phone.
4. Rehearse the [demo](../05-demo.md) with a projector. In the [pilot](../06-pilot.md), target four of five students finding the correct receipt unaided within 60 seconds and zero false confirmations. These are goals, not measured results.
