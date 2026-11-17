import assert from "node:assert/strict";
import test from "node:test";
import configure from "../vite.config.js";

test("local development proxies API paths while retaining query strings", () => {
  const config = configure({ command: "serve", mode: "development" });
  assert.equal(config.define["import.meta.env.VITE_API_URL"], '"/api"');
  assert.equal(config.server.host, "127.0.0.1");
  assert.equal(
    config.server.proxy["/api"].rewrite("/api/me/context?semester=1"),
    "/me/context?semester=1",
  );
  assert.ok(config.server.proxy["/api"].target);
});

test("production keeps its configured API origin and canonical source alias", () => {
  const config = configure({ command: "build", mode: "production" });
  assert.deepEqual(config.define, {});
  assert.match(
    config.resolve.alias["@"].replaceAll("\\", "/"),
    /frontend\/src$/,
  );
});
