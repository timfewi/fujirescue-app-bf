import { createServer } from "node:net";

export const host = "127.0.0.1";
export const defaultPort = 8010;

function available(port: number) {
  return new Promise<boolean>((resolve, reject) => {
    const server = createServer();
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") resolve(false);
      else reject(error);
    });
    server.listen(port, host, () => server.close(() => resolve(true)));
  });
}

export async function previewPort(first = defaultPort) {
  for (let port = first; port < first + 10; port++) {
    if (await available(port)) return port;
  }
  throw new Error(`All preview ports ${first}–${first + 9} on ${host} are in use.`);
}
