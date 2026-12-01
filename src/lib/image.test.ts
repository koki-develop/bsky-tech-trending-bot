import assert from "node:assert/strict";
import { describe, test } from "node:test";
import sharp from "sharp";
import { resizeImage } from "./image";

const image = async (
  width: number,
  height: number,
  format: "png" | "webp",
): Promise<ArrayBuffer> => {
  const buffer = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 32, g: 96, b: 160, alpha: 0.5 },
    },
  })
    .toFormat(format)
    .toBuffer();
  return new Uint8Array(buffer).buffer;
};

describe("resizeImage", () => {
  const cases: {
    name: string;
    input: [number, number, "png" | "webp"];
    want: { width: number; height: number };
  }[] = [
    {
      name: "shrinks a large transparent PNG to the width",
      input: [1600, 900, "png"],
      want: { width: 800, height: 450 },
    },
    {
      name: "does not enlarge a small PNG",
      input: [400, 200, "png"],
      want: { width: 400, height: 200 },
    },
    {
      name: "shrinks a large WebP to the width",
      input: [1600, 900, "webp"],
      want: { width: 800, height: 450 },
    },
  ];

  for (const { name, input, want } of cases) {
    test(name, async () => {
      const resized = await resizeImage(await image(...input), 800);
      const metadata = await sharp(resized).metadata();

      assert.deepEqual(
        {
          format: metadata.format,
          width: metadata.width,
          height: metadata.height,
          progressive: metadata.isProgressive,
        },
        { format: "jpeg", progressive: true, ...want },
      );
    });
  }
});
