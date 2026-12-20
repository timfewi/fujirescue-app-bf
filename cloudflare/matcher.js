// Nearest example by TF-IDF cosine similarity. Fit only on bundled phrases, never on user input.
const training = {
  verified: [
    "did my guestbook message arrive",
    "verify a successful post",
    "entry confirmed",
    "receipt matches",
    "alp-42",
  ],
  wrong_contract: [
    "wrong guestbook",
    "different contract address",
    "incorrect destination",
    "wrong contract",
  ],
  ambiguous: [
    "duplicate messages",
    "two identical entries",
    "multiple matches",
    "same message twice",
    "echo-09",
  ],
  partial: [
    "network unavailable",
    "incomplete search",
    "missing receipt",
    "connection dropped",
    "interrupted scan",
    "timeout",
    "gap-10",
  ],
  wrong_code: [
    "wrong message",
    "different text",
    "code mismatch",
    "incorrect message",
    "content doesn't match",
  ],
  reverted: [
    "failed transaction",
    "execution reverted",
    "why did my transaction fail",
    "revert",
    "unsuccessful",
  ],
};
const tokens = (phrase) =>
  [...new Set(phrase.toLowerCase().match(/[a-z0-9-]+/g) ?? [])].filter(
    (word) => !["did", "my", "a", "why", "transaction"].includes(word),
  );
const samples = Object.entries(training).flatMap(([state, phrases]) =>
  phrases.map((phrase) => ({ state, words: tokens(phrase) })),
);
const frequency = new Map();
for (const { words } of samples) {
  for (const word of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
}
function vector(words) {
  const values = words.map((word) => Math.log((samples.length + 1) / (frequency.get(word) ?? 1)));
  const norm = Math.hypot(...values);
  return new Map(words.map((word, i) => [word, values[i] / norm]));
}
const examples = samples.map(({ state, words }) => ({ state, weights: vector(words) }));
export function match(question) {
  if (/0x[a-f0-9]{6}|@|\b(seed|private key|password|recovery phrase)\b/i.test(question)) return;
  const query = vector(tokens(question));
  if (query.size === 1 && (query.has("wrong") || query.has("different"))) return;
  const scores = new Map();
  for (const { state, weights } of examples) {
    let score = 0;
    for (const [word, weight] of weights) score += weight * (query.get(word) ?? 0);
    scores.set(state, Math.max(scores.get(state) ?? 0, score));
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (first[1] >= 0.43 && first[1] - second[1] > 0.06) return first[0];
}
