import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { AppBskyFeedPost, UnicodeString } from "@atproto/api";
import { PostText, buildPostText } from "./postText";

// Bluesky counts text graphemes with Intl.Segmenter.
const graphemes = (text: string) =>
  [...new Intl.Segmenter().segment(text)].length;

// What each facet covers in the text, read from its byte range the way Bluesky reads it.
const facets = (post: PostText) =>
  (post.facets ?? []).map((facet) => ({
    text: new UnicodeString(post.text).slice(
      facet.index.byteStart,
      facet.index.byteEnd,
    ),
    features: facet.features,
  }));

const link = (text: string, uri: string) => ({
  text,
  features: [{ $type: "app.bsky.richtext.facet#link", uri }],
});

const assertValidRecord = (post: PostText) => {
  const result = AppBskyFeedPost.validateRecord({
    $type: "app.bsky.feed.post",
    text: post.text,
    facets: post.facets,
    createdAt: "2026-11-30T00:00:00.000Z",
  });
  assert.ok(result.success, result.success ? "" : result.error.message);
};

describe("buildPostText", () => {
  test("keeps a short title and shows the link the way the Bluesky app does", () => {
    const post = buildPostText(
      "Zennの記事",
      "https://zenn.dev/example/articles/0123456789abcd",
    );

    assert.equal(post.text, "Zennの記事\nzenn.dev/example/arti...");
    assert.deepEqual(facets(post), [
      link(
        "zenn.dev/example/arti...",
        "https://zenn.dev/example/articles/0123456789abcd",
      ),
    ]);
    assertValidRecord(post);
  });

  test("cuts the end of a long title that failed to post", () => {
    const post = buildPostText(
      "GitHub - er2es/fuzzphony: Fuzzphony is a PostgreSQL-native search layer for PHP and Symfony: typo-tolerant, accent-insensitive, ranked full-text search with filters and a real query language, without Elasticsearch, Meilisearch or any other service. Tables are never altered; a sidecar index table sits next to them.",
      "https://github.com/er2es/fuzzphony",
    );

    assert.equal(
      post.text,
      "GitHub - er2es/fuzzphony: Fuzzphony is a PostgreSQL-native search layer for PHP and Symfony: typo-tolerant, accent-insensitive, ranked full-text search with filters and a real query language, without Elasticsearch, Meilisearch or any other service. Tables are never altere…\ngithub.com/er2es/fuzzph...",
    );
    assert.equal(graphemes(post.text), 300);
    assert.deepEqual(facets(post), [
      link("github.com/er2es/fuzzph...", "https://github.com/er2es/fuzzphony"),
    ]);
    assertValidRecord(post);
  });

  test("fits a long URL that failed to post without cutting the title", () => {
    const speakerdeck = buildPostText(
      "ESの実践知とAI時代の再評価 〜「暗黙の前提」を排除し開発の認知負荷を下げる〜 / Practical Event Sourcing in the AI Era: Removing Hidden Assumptions for Clarity",
      "https://speakerdeck.com/bitkey/practical-event-sourcing-in-the-ai-era-removing-hidden-assumptions-for-claritypractical-event-sourcing-in-the-ai-era-removing-hidden-assumptions-for-clarity",
    );
    assert.equal(
      speakerdeck.text,
      "ESの実践知とAI時代の再評価 〜「暗黙の前提」を排除し開発の認知負荷を下げる〜 / Practical Event Sourcing in the AI Era: Removing Hidden Assumptions for Clarity\nspeakerdeck.com/bitkey/pract...",
    );
    assert.deepEqual(facets(speakerdeck), [
      link(
        "speakerdeck.com/bitkey/pract...",
        "https://speakerdeck.com/bitkey/practical-event-sourcing-in-the-ai-era-removing-hidden-assumptions-for-claritypractical-event-sourcing-in-the-ai-era-removing-hidden-assumptions-for-clarity",
      ),
    ]);
    assertValidRecord(speakerdeck);

    const scrapbox = buildPostText(
      "理解がボトルネックなら理解を高速化すればいいじゃない - funwarioisii",
      "https://scrapbox.io/funwarioisii/%E7%90%86%E8%A7%A3%E3%81%8C%E3%83%9C%E3%83%88%E3%83%AB%E3%83%8D%E3%83%83%E3%82%AF%E3%81%AA%E3%82%89%E7%90%86%E8%A7%A3%E3%82%92%E9%AB%98%E9%80%9F%E5%8C%96%E3%81%99%E3%82%8C%E3%81%B0%E3%81%84%E3%81%84%E3%81%98%E3%82%83%E3%81%AA%E3%81%84",
    );
    assert.equal(
      scrapbox.text,
      "理解がボトルネックなら理解を高速化すればいいじゃない - funwarioisii\nscrapbox.io/funwarioisii...",
    );
    assert.deepEqual(facets(scrapbox), [
      link(
        "scrapbox.io/funwarioisii...",
        "https://scrapbox.io/funwarioisii/%E7%90%86%E8%A7%A3%E3%81%8C%E3%83%9C%E3%83%88%E3%83%AB%E3%83%8D%E3%83%83%E3%82%AF%E3%81%AA%E3%82%89%E7%90%86%E8%A7%A3%E3%82%92%E9%AB%98%E9%80%9F%E5%8C%96%E3%81%99%E3%82%8C%E3%81%B0%E3%81%84%E3%81%84%E3%81%98%E3%82%83%E3%81%AA%E3%81%84",
      ),
    ]);
    assertValidRecord(scrapbox);
  });

  // "zenn.dev/a" is 10 graphemes, so the text is the title's graphemes plus 11.
  test("keeps a text of 300 graphemes as it is", () => {
    const post = buildPostText("a".repeat(289), "https://zenn.dev/a");

    assert.equal(post.text, `${"a".repeat(289)}\nzenn.dev/a`);
    assert.equal(graphemes(post.text), 300);
    assertValidRecord(post);
  });

  test("cuts a text of 301 graphemes to 300", () => {
    const post = buildPostText("a".repeat(290), "https://zenn.dev/a");

    assert.equal(post.text, `${"a".repeat(288)}…\nzenn.dev/a`);
    assert.equal(graphemes(post.text), 300);
    assert.deepEqual(facets(post), [link("zenn.dev/a", "https://zenn.dev/a")]);
    assertValidRecord(post);
  });

  // @atproto/api 0.13.19 checks records with graphemer, which counts a
  // Devanagari conjunct as two graphemes where Bluesky counts one, so that
  // record is not checked here.
  for (const [name, cluster, checkRecord] of [
    ["a family emoji", "👨‍👩‍👧‍👦", true],
    ["a flag", "🇯🇵", true],
    ["か with a combining voiced sound mark", "が", true],
    ["a Devanagari conjunct", "क्ष", false],
  ] as const) {
    test(`cuts between graphemes, not inside ${name}`, () => {
      const post = buildPostText(
        `${"a".repeat(287)}${cluster}${cluster}b`,
        "https://zenn.dev/a",
      );

      assert.equal(post.text, `${"a".repeat(287)}${cluster}…\nzenn.dev/a`);
      assert.equal(graphemes(post.text), 300);
      assert.deepEqual(facets(post), [
        link("zenn.dev/a", "https://zenn.dev/a"),
      ]);
      if (checkRecord) assertValidRecord(post);
    });
  }

  for (const [name, spaces] of [
    ["a space", " "],
    ["an ideographic space", "　"],
    ["a run of spaces", "  　"],
  ]) {
    test(`leaves no ${name} before the ellipsis`, () => {
      const post = buildPostText(
        `${"a".repeat(290 - spaces.length - 2)}${spaces}bb`,
        "https://zenn.dev/a",
      );

      assert.equal(
        post.text,
        `${"a".repeat(290 - spaces.length - 2)}…\nzenn.dev/a`,
      );
      assert.deepEqual(facets(post), [
        link("zenn.dev/a", "https://zenn.dev/a"),
      ]);
      assertValidRecord(post);
    });
  }

  test("keeps the whole URL of a link in the title that the cut goes through", () => {
    const post = buildPostText(
      `${"a".repeat(275)} https://example.com/x ${"b".repeat(10)}`,
      "https://zenn.dev/a",
    );

    assert.equal(post.text, `${"a".repeat(275)} example.com/…\nzenn.dev/a`);
    assert.equal(graphemes(post.text), 300);
    assert.deepEqual(facets(post), [
      link("example.com/", "https://example.com/x"),
      link("zenn.dev/a", "https://zenn.dev/a"),
    ]);
    assertValidRecord(post);
  });

  test("drops a link in the title that is cut off entirely", () => {
    const post = buildPostText(
      `${"a".repeat(290)} https://example.com/x`,
      "https://zenn.dev/a",
    );

    assert.equal(post.text, `${"a".repeat(288)}…\nzenn.dev/a`);
    assert.deepEqual(facets(post), [link("zenn.dev/a", "https://zenn.dev/a")]);
    assertValidRecord(post);
  });

  // A carriage return before the newline after the title makes one grapheme
  // with it.
  test("counts a title ending in a carriage return as it is cut", () => {
    const post = buildPostText(`${"a".repeat(300)}\r`, "https://zenn.dev/a");

    assert.equal(post.text, `${"a".repeat(288)}…\nzenn.dev/a`);
    assert.equal(graphemes(post.text), 300);
    assert.deepEqual(facets(post), [link("zenn.dev/a", "https://zenn.dev/a")]);
    assertValidRecord(post);
  });

  test("keeps the link of an article whose URL ends in a newline", () => {
    const post = buildPostText("a".repeat(300), "https://zenn.dev/a\n");

    assert.equal(post.text, `${"a".repeat(287)}…\nzenn.dev/a\n`);
    assert.equal(graphemes(post.text), 300);
    assert.deepEqual(facets(post), [link("zenn.dev/a", "https://zenn.dev/a")]);
    assertValidRecord(post);
  });

  test("keeps the links after a domain written into Japanese text in place", () => {
    const post = buildPostText(
      "Socket.ioとPrisma で作る Fly.io デプロイ",
      "https://zenn.dev/a",
    );

    assert.equal(
      post.text,
      "Socket.ioとPrisma で作る Fly.io デプロイ\nzenn.dev/a",
    );
    assert.deepEqual(facets(post), [
      link("Socket.ioとPrisma", "https://Socket.ioとPrisma"),
      link("Fly.io", "https://Fly.io"),
      link("zenn.dev/a", "https://zenn.dev/a"),
    ]);
    assertValidRecord(post);
  });

  test("keeps a hashtag after a domain written into Japanese text in place", () => {
    const post = buildPostText("Socket.ioで作る #nodejs", "https://zenn.dev/a");

    assert.equal(post.text, "Socket.ioで作る #nodejs\nzenn.dev/a");
    assert.deepEqual(facets(post), [
      link("Socket.ioで作る", "https://Socket.ioで作る"),
      {
        text: "#nodejs",
        features: [{ $type: "app.bsky.richtext.facet#tag", tag: "nodejs" }],
      },
      link("zenn.dev/a", "https://zenn.dev/a"),
    ]);
    assertValidRecord(post);
  });

  for (const handle of ["@foo.bsky.social", "@foo.bar"]) {
    test(`leaves ${handle} in the title as text without a mention`, () => {
      const post = buildPostText(`${handle} さんの記事`, "https://zenn.dev/a");

      assert.equal(post.text, `${handle} さんの記事\nzenn.dev/a`);
      assert.deepEqual(facets(post), [
        link("zenn.dev/a", "https://zenn.dev/a"),
      ]);
      assertValidRecord(post);
    });
  }
});
