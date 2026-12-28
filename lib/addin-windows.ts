/**
 * Builds the Windows setup file for the PowerPoint add-in: a small batch file with the
 * manifest inside it. It saves the manifest under the person's own profile and registers it
 * with PowerPoint for that person only, so it needs no administrator rights and no
 * Microsoft 365 work account. It uses the same per-user registry value as Microsoft's
 * office-addin-dev-settings tool. Running it again offers to reinstall or remove Polly.
 */

/** Reads the add-in's id from a manifest. */
export function manifestId(xml: string): string {
  const id = /<Id>\s*([0-9a-fA-F-]{36})\s*<\/Id>/.exec(xml)?.[1];
  if (!id) throw new Error("The add-in manifest has no valid <Id>.");
  return id;
}

const NEVER = "@SKIP@";

export function windowsSetupScript(manifestXml: string, opts: { appUrl: string; dev?: boolean }): string {
  const id = manifestId(manifestXml);
  // Comments aren't needed on the person's PC, and the batch file must stay plain ASCII.
  const xml = manifestXml.replace(/<!--[\s\S]*?-->\s*/g, "").trim();
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(xml)) throw new Error("The add-in manifest must be plain ASCII (outside comments).");
  const name = opts.dev ? "Polly Live Poll (dev)" : "Polly Live Poll";
  const helpUrl = `${opts.appUrl}/admin/addin`;

  const script = [
    "@echo off",
    "setlocal EnableExtensions DisableDelayedExpansion",
    "title Polly setup for PowerPoint",
    `set "ID=${id}"`,
    `set "DIR=%LOCALAPPDATA%\\Polly\\${opts.dev ? "PowerPointDev" : "PowerPoint"}"`,
    'set "MANIFEST=%DIR%\\polly-manifest.xml"',
    'set "KEY=HKCU\\Software\\Microsoft\\Office\\16.0\\WEF\\Developer"',
    "echo.",
    `echo  ${name.replace(/[()]/g, "^$&")} - setup for PowerPoint on Windows`,
    "echo  ------------------------------------------------------",
    "echo  This adds Polly to PowerPoint for your Windows account only.",
    "echo.",
    'reg query "%KEY%" /v "%ID%" >nul 2>&1',
    "if errorlevel 1 goto install",
    "echo  Polly is already set up on this computer.",
    'choice /C IRC /N /M " Press I to install it again, R to remove it, or C to cancel: "',
    "if errorlevel 3 goto end",
    "if errorlevel 2 goto remove",
    "",
    ":install",
    'if not exist "%DIR%" mkdir "%DIR%"',
    `more +${NEVER} "%~f0" > "%MANIFEST%"`,
    'findstr /C:"</OfficeApp>" "%MANIFEST%" >nul 2>&1',
    "if errorlevel 1 goto failed",
    'reg add "%KEY%" /v "%ID%" /t REG_SZ /d "%MANIFEST%" /f >nul 2>&1',
    "if errorlevel 1 goto failed",
    "echo.",
    "echo  Done. Next:",
    "echo   1. Close every PowerPoint window, then open PowerPoint again.",
    "echo   2. Open a presentation. Go to Home, Add-ins ^(or Insert, My Add-ins^).",
    `echo   3. Under Developer Add-ins, choose ${name.replace(/[()]/g, "^$&")}.`,
    "echo.",
    "echo  Run this file again if you ever want to remove Polly.",
    "goto help",
    "",
    ":remove",
    'reg delete "%KEY%" /v "%ID%" /f >nul 2>&1',
    "if errorlevel 1 goto failed",
    'if exist "%MANIFEST%" del "%MANIFEST%"',
    "echo.",
    "echo  Polly was removed. Restart PowerPoint to finish.",
    "goto help",
    "",
    ":failed",
    "echo.",
    "echo  Polly couldn't be set up. Your organization may block this kind of change.",
    "echo  You can still run your polls in a web browser, without the add-in.",
    "",
    ":help",
    "echo.",
    `echo  Help: ${helpUrl}`,
    "echo.",
    "pause",
    "",
    ":end",
    "exit /b",
  ];
  // "more +N" skips the script's own lines, so what's left is the manifest.
  const lines = script.map((l) => l.replace(NEVER, String(script.length)));
  return [...lines, ...xml.split(/\r?\n/)].join("\r\n") + "\r\n";
}
