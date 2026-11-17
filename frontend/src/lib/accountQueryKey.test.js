import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { accountQueryKey } from "./accountQueryKey.js";

test("late account responses cannot populate another account's query cache", async () => {
  const client = new QueryClient();
  let finishOldRequest;
  const oldRequest = client.fetchQuery({
    queryKey: accountQueryKey("study", 1, "progress"),
    queryFn: () => new Promise((resolve) => { finishOldRequest = resolve; }),
  });
  try {
    client.setQueryData(accountQueryKey("study", 2, "progress"), ["new account"]);
    finishOldRequest(["old account"]);
    await oldRequest;
    assert.deepEqual(client.getQueryData(accountQueryKey("study", 2, "progress")), ["new account"]);
    assert.equal(client.getQueryData(accountQueryKey("study", null, "progress")), undefined);
    // Existing namespace invalidation/reset continues to cover all account scopes.
    client.removeQueries({ queryKey: ["study"] });
    assert.equal(client.getQueryCache().getAll().length, 0);
  } finally { client.clear(); }
});
