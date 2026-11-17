import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { retryQuery } from "./queryRetry.js";

test("permanent API failures execute once, transient failures retry once", async () => {
  for (const [error, expected] of [
    [{ status: 401 }, 1],
    [{ status: 403 }, 1],
    [{ status: 409 }, 1],
    [{ status: 422 }, 1],
    [{ status: 429 }, 1],
    [{ name: "AbortError" }, 1],
    [{ status: 503 }, 2],
    [new TypeError("Network unavailable"), 2],
  ]) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: retryQuery, retryDelay: 0 } },
    });
    let calls = 0;
    try {
      await assert.rejects(
        client.fetchQuery({
          queryKey: ["failure"],
          queryFn: () => {
            calls++;
            throw error;
          },
        }),
      );
      assert.equal(calls, expected);
    } finally {
      client.clear();
    }
  }
});
