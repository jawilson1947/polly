import { describe, expect, it } from "vitest";
import { imagePdf } from "../lib/image-pdf";

const make = (url: string) =>
  imagePdf({ jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), pixelWidth: 1, pixelHeight: 1, title: "Réunion 🎉 (1)", altText: "x", link: { url, x: 10, y: 20, width: 30, height: 40 } });

describe("flyer PDF", () => {
  it("records where each object starts", () => {
    const text = Buffer.from(make("https://poll-y.com/p/K7M4XQ")).toString("latin1");
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const rows = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)];
    expect(rows).toHaveLength(10);
    rows.forEach((r, i) => expect(text.slice(Number(r[1])).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(text).toContain("/Rect[10.00 732.00 40.00 772.00]");
  });
  it("refuses a link that could break out of the PDF string", () => {
    expect(() => make("https://x.test/)>>")).toThrow();
  });
});
