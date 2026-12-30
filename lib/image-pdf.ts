/**
 * A one-page US Letter PDF holding one full-page JPEG, with a clickable area over the link.
 * Drawing the page as a picture means a poll name in any language or with emoji prints correctly.
 */
export const LETTER = { width: 612, height: 792 };

type Box = { x: number; y: number; width: number; height: number };

const utf16 = (s: string) => {
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return `<${hex}>`;
};

export function imagePdf(opts: {
  jpeg: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
  title: string;
  /** What the page says, for screen readers. */
  altText: string;
  /** Position in points from the top left. */
  link: Box & { url: string };
}): Uint8Array<ArrayBuffer> {
  const { width: W, height: H } = LETTER;
  const { link } = opts;
  if (!/^https?:\/\/[A-Za-z0-9.:/_-]+$/.test(link.url)) throw new Error("Unexpected link");
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const put = (d: string | Uint8Array) => {
    const b = typeof d === "string" ? enc.encode(d) : d;
    parts.push(b);
    size += b.length;
  };
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = size;
    put(`${n} 0 obj\n${body}\n`);
    if (stream) {
      put("stream\n");
      put(stream);
      put("\nendstream\n");
    }
    put("endobj\n");
  };
  const content = enc.encode(`/Figure <</MCID 0>> BDC q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q EMC`);
  const rect = [link.x, H - link.y - link.height, link.x + link.width, H - link.y].map((v) => v.toFixed(2)).join(" ");

  put("%PDF-1.7\n");
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, "<</Type/Catalog/Pages 2 0 R/MarkInfo<</Marked true>>/StructTreeRoot 8 0 R/ViewerPreferences<</DisplayDocTitle true>>>>");
  obj(2, "<</Type/Pages/Kids[3 0 R]/Count 1>>");
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</Im0 5 0 R>>>>/Contents 4 0 R/Annots[6 0 R]/StructParents 0>>`);
  obj(4, `<</Length ${content.length}>>`, content);
  obj(5, `<</Type/XObject/Subtype/Image/Width ${opts.pixelWidth}/Height ${opts.pixelHeight}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${opts.jpeg.length}>>`, opts.jpeg);
  obj(6, `<</Type/Annot/Subtype/Link/Rect[${rect}]/Border[0 0 0]/F 4/Contents${utf16(link.url)}/A<</S/URI/URI(${link.url})>>>>`);
  obj(7, `<</Title${utf16(opts.title)}/Producer(Polly)>>`);
  obj(8, "<</Type/StructTreeRoot/K 9 0 R/ParentTree 10 0 R>>");
  obj(9, `<</Type/StructElem/S/Figure/P 8 0 R/Pg 3 0 R/K 0/Alt${utf16(opts.altText)}>>`);
  obj(10, "<</Nums[0[9 0 R]]>>");
  const start = size;
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let n = 1; n < offsets.length; n++) put(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  put(`trailer\n<</Size ${offsets.length}/Root 1 0 R/Info 7 0 R>>\nstartxref\n${start}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
