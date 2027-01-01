import { afterEach, expect, it, vi } from "vitest";

import { GET } from "../app/api/[...path]/route";

afterEach(() => vi.unstubAllGlobals());

async function askedFor(address: string, path: string[]) {
  const service = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", service);
  await GET(new Request(`http://127.0.0.1:3000/api/${address}`), { params: Promise.resolve({ path }) });
  return (service.mock.calls as unknown[][])[0][0];
}

it("passes the question after the path on to the service", async () => {
  expect(await askedFor("quiz?number=7", ["quiz"])).toBe("http://127.0.0.1:8000/quiz?number=7");
});

it("asks for the path alone if there is no question", async () => {
  expect(await askedFor("quiz", ["quiz"])).toBe("http://127.0.0.1:8000/quiz");
});
