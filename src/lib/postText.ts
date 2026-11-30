import { AppBskyRichtextFacet, RichText, UnicodeString } from "@atproto/api";

// app.bsky.feed.post allows 300 graphemes of text, and Bluesky counts them
// with Intl.Segmenter.
const MAX_GRAPHEMES = 300;
const ELLIPSIS = "…";
const segmenter = new Intl.Segmenter();

export type PostText = { text: string; facets?: AppBskyRichtextFacet.Main[] };

// Builds the text of a post: the title, a newline and the link. Links are
// shown shortened as the Bluesky app does, and the end of the title is cut
// when the text would go over the limit.
export const buildPostText = (title: string, link: string): PostText => {
  const titleText = toRichText(title);
  const linkText = toRichText(link);
  truncateTitle(titleText, `\n${linkText.text}`);

  return join(titleText, linkText);
};

// The title and the link are read apart, so where one ends never has to be
// found again in the text.
const toRichText = (text: string) => {
  const richText = new RichText({ text });
  richText.detectFacetsWithoutResolution();
  removeMentions(richText);
  shortenLinks(richText);
  return richText;
};

const join = (title: RichText, link: RichText): PostText => {
  const offset = new UnicodeString(`${title.text}\n`).length;
  const facets = [
    ...(title.facets ?? []),
    ...(link.facets ?? []).map((facet) => ({
      ...facet,
      index: {
        byteStart: facet.index.byteStart + offset,
        byteEnd: facet.index.byteEnd + offset,
      },
    })),
  ];

  return {
    text: `${title.text}\n${link.text}`,
    facets: facets.length > 0 ? facets : undefined,
  };
};

// A title is someone else's words, so a handle in it stays plain text rather
// than notifying that account.
const removeMentions = (richText: RichText) => {
  richText.facets = richText.facets?.filter(
    (facet) => !facet.features.some(AppBskyRichtextFacet.isMention),
  );
};

// Shows each link as the Bluesky app does (toShortUrl in bluesky-social/social-app),
// while the facet keeps the whole URL.
const shortenLinks = (richText: RichText) => {
  for (const facet of richText.facets ?? []) {
    if (!facet.features.some(AppBskyRichtextFacet.isLink)) continue;

    const { byteStart, byteEnd } = facet.index;
    const shortened = new UnicodeString(
      toShortUrl(richText.unicodeText.slice(byteStart, byteEnd)),
    );
    insert(richText, byteStart, shortened.utf16);
    facet.index.byteStart = byteStart;
    facet.index.byteEnd = byteStart + shortened.length;
    richText.delete(byteStart + shortened.length, byteEnd + shortened.length);
  }
};

const toShortUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return url;
    }
    const path =
      (parsed.pathname === "/" ? "" : parsed.pathname) +
      parsed.search +
      parsed.hash;
    return path.length > 15
      ? `${parsed.host}${path.slice(0, 13)}...`
      : `${parsed.host}${path}`;
  } catch {
    return url;
  }
};

// Cuts the end of the title, on a grapheme boundary, so that the title with
// an ellipsis in place of what was cut and the rest of the text after it fit
// in the limit. Facets in the cut part go with it.
const truncateTitle = (title: RichText, rest: string) => {
  if (countGraphemes(title.text + rest) <= MAX_GRAPHEMES) return;

  // Nothing after the ellipsis joins with it into one grapheme, so what is
  // kept can be counted apart from the rest.
  const keep = Math.max(MAX_GRAPHEMES - countGraphemes(ELLIPSIS + rest), 0);
  const kept = [...segmenter.segment(title.text)]
    .slice(0, keep)
    .map(({ segment }) => segment)
    .join("")
    .trimEnd();

  const cutStart = title.unicodeText.utf16IndexToUtf8Index(kept.length);
  title.delete(cutStart, title.unicodeText.length);
  insert(title, cutStart, ELLIPSIS);
};

// RichText.insert moves the facets after the inserted text by its UTF-16
// length rather than its UTF-8 length (still so in @atproto/api 0.32.9), which
// leaves them on the wrong bytes after text that is not ASCII.
const insert = (richText: RichText, index: number, text: string) => {
  const added = new UnicodeString(text).length;
  richText.unicodeText = new UnicodeString(
    richText.unicodeText.slice(0, index) +
      text +
      richText.unicodeText.slice(index),
  );
  for (const facet of richText.facets ?? []) {
    if (index <= facet.index.byteStart) {
      facet.index.byteStart += added;
      facet.index.byteEnd += added;
    } else if (index < facet.index.byteEnd) {
      facet.index.byteEnd += added;
    }
  }
};

const countGraphemes = (text: string) => [...segmenter.segment(text)].length;
