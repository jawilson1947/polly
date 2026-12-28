import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { platformFromUserAgent, setupOption } from "../lib/addin-setup";
import { manifestId, windowsSetupScript } from "../lib/addin-windows";

const appUrl = "https://polly.example.org";

describe.each(["manifest.xml", "manifest.dev.xml"])("Windows setup file from %s", (file) => {
  const xml = readFileSync(`addin/${file}`, "utf8");
  const script = windowsSetupScript(xml, { appUrl, dev: file.includes("dev") });
  const lines = script.split("\r\n");

  it("uses Windows line endings and plain ASCII", () => {
    expect(script.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    expect(script).toMatch(/^[\x09\x0a\x0d\x20-\x7e]*$/);
  });
  it("skips exactly its own lines, leaving the manifest", () => {
    const skip = Number(/more \+(\d+) /.exec(script)![1]);
    expect(lines[skip - 1]).toBe("exit /b");
    const left = lines.slice(skip).join("\n").trim();
    expect(left.startsWith("<?xml")).toBe(true);
    expect(left.endsWith("</OfficeApp>")).toBe(true);
    expect(manifestId(left)).toBe(manifestId(xml));
  });
  it("registers the manifest's own id, for the current user only", () => {
    expect(script).toContain(`set "ID=${manifestId(xml)}"`);
    expect(script).toContain("HKCU\\");
    expect(script).not.toContain("HKLM");
  });
  it("only jumps to labels that exist", () => {
    for (const [, label] of script.matchAll(/goto (\w+)/g)) expect(lines).toContain(`:${label}`);
  });
});

describe("setup page choices", () => {
  it("picks a starting tab from the browser", () => {
    expect(platformFromUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("windows");
    expect(platformFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("mac");
    expect(platformFromUserAgent("Mozilla/5.0 (X11; CrOS x86_64)")).toBe("web");
    expect(platformFromUserAgent(null)).toBe("web");
  });
  it("accepts only known tabs", () => {
    expect(setupOption("it", "windows")).toBe("it");
    expect(setupOption("nonsense", "mac")).toBe("mac");
    expect(setupOption(undefined, "windows")).toBe("windows");
  });
});
