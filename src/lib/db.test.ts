import assert from "node:assert/strict";
import { createServer } from "node:http";
import { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

type Request = { target?: string | string[]; body: unknown };

// A stand-in for DynamoDB: records each request and answers with the next response.
const requests: Request[] = [];
const responses: unknown[] = [];
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", () => {
    requests.push({
      target: req.headers["x-amz-target"],
      body: JSON.parse(body),
    });
    res.writeHead(200, { "content-type": "application/x-amz-json-1.0" });
    res.end(JSON.stringify(responses.shift() ?? {}));
  });
});

let db: typeof import("./db");

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  process.env.AWS_ENDPOINT_URL_DYNAMODB = `http://127.0.0.1:${port}`;
  process.env.AWS_ACCESS_KEY_ID = "test";
  process.env.AWS_SECRET_ACCESS_KEY = "test";
  db = await import("./db");
});

after(() => {
  server.closeAllConnections();
  server.close();
});

describe("existsItem", () => {
  const cases: { name: string; response: unknown; want: boolean }[] = [
    {
      name: "is true when DynamoDB returns the item",
      response: { Item: { url: { S: "https://example.com/a" } } },
      want: true,
    },
    {
      name: "is false when DynamoDB returns no item",
      response: {},
      want: false,
    },
  ];

  for (const { name, response, want } of cases) {
    test(name, async () => {
      requests.length = 0;
      responses.push(response);

      assert.equal(await db.existsItem("https://example.com/a"), want);
      assert.deepEqual(requests, [
        {
          target: "DynamoDB_20120810.GetItem",
          body: {
            TableName: "bsky-tech-trending-bot-items",
            Key: { url: { S: "https://example.com/a" } },
          },
        },
      ]);
    });
  }
});

describe("saveItem", () => {
  test("puts the url with a ttl seven days ahead", async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date("2026-11-30T12:00:00Z"),
    });
    requests.length = 0;

    await db.saveItem("https://example.com/a");

    assert.deepEqual(requests, [
      {
        target: "DynamoDB_20120810.PutItem",
        body: {
          TableName: "bsky-tech-trending-bot-items",
          Item: {
            url: { S: "https://example.com/a" },
            ttl: { N: "1796644800" },
          },
        },
      },
    ]);
  });
});
