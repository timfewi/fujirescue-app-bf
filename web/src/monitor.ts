// Serialize reads and back off. The caller owns cancellation and the original transaction ID.
export async function monitor<T>(
  signal: AbortSignal,
  read: (signal: AbortSignal) => Promise<T>,
  update: (result: T) => boolean,
  delay = 0,
) {
  for (let count = 0; count < 10 && !signal.aborted; count++) {
    if (delay) {
      await new Promise<void>((resolve) => {
        function finish() {
          clearTimeout(timer);
          signal.removeEventListener("abort", finish);
          resolve();
        }
        const timer = setTimeout(finish, delay);
        signal.addEventListener("abort", finish, { once: true });
      });
    }
    if (signal.aborted) return;
    const result = await read(AbortSignal.any([signal, AbortSignal.timeout(30000)]));
    if (signal.aborted || !update(result)) return;
    delay = Math.min(10000, delay + 2000);
  }
}
