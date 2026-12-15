"use client";

/// <reference types="office-js" />

import { themeFromDeck, type BuiltInThemeId, type DeckColors, type StageTheme } from "@/lib/themes";

let loading: Promise<boolean> | null = null;

/**
 * Loads Office.js from Microsoft's CDN. Resolves true inside PowerPoint, false in a normal browser.
 * Office.js removes history.pushState/replaceState in some hosts, which breaks Next.js,
 * so they're saved before it loads and put back afterwards.
 */
export function loadOffice(): Promise<boolean> {
  if (loading) return loading;
  loading = new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    const push = window.history.pushState;
    const replace = window.history.replaceState;
    const restore = () => {
      window.history.pushState = push;
      window.history.replaceState = replace;
    };
    const ready = () => {
      restore();
      if (!window.Office) return resolve(false);
      window.Office.onReady((info) => {
        restore();
        resolve(!!info.host);
      });
    };
    if (window.Office) return ready();
    const s = document.createElement("script");
    s.src = "https://appsforoffice.microsoft.com/lib/1/hosted/office.js";
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      restore();
      resolve(false);
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** "edit" while building slides, "read" during the slideshow (and reading view). */
export function getActiveView(): Promise<"edit" | "read"> {
  return new Promise((resolve) => {
    try {
      Office.context.document.getActiveViewAsync((r) => resolve(r.status === Office.AsyncResultStatus.Succeeded && r.value === "read" ? "read" : "edit"));
    } catch {
      resolve("edit");
    }
  });
}

/** The id of the slide currently selected (edit view) or shown (slideshow). */
export function getCurrentSlideId(): Promise<number | null> {
  return new Promise((resolve) => {
    try {
      Office.context.document.getSelectedDataAsync(Office.CoercionType.SlideRange, (r) => {
        const slides = (r.value as { slides?: Array<{ id: number }> } | undefined)?.slides;
        resolve(r.status === Office.AsyncResultStatus.Succeeded && slides?.length ? slides[0].id : null);
      });
    } catch {
      resolve(null);
    }
  });
}

/** Per-slide settings, saved inside the .pptx (each Polly box on a slide has its own). */
export type SlideConfig = {
  pollId: number;
  pollName: string;
  role: "join" | "question";
  position: number | null;
  slideId: number | null;
  /** "deck" matches the slide's own theme; otherwise one of Polly's themes. Missing on slides set up before themes. */
  look?: Look;
  /** Colors and title font read from the slide when it was saved, used when look is "deck". */
  deckTheme?: StageTheme | null;
};

export type Look = "deck" | BuiltInThemeId;

export function readSlideConfig(): SlideConfig | null {
  try {
    return (Office.context.document.settings.get("polly") as SlideConfig | null) ?? null;
  } catch {
    return null;
  }
}

export function saveSlideConfig(cfg: SlideConfig): Promise<boolean> {
  return new Promise((resolve) => {
    Office.context.document.settings.set("polly", cfg);
    Office.context.document.settings.saveAsync((r) => resolve(r.status === Office.AsyncResultStatus.Succeeded));
  });
}

// ---- Deck theme (PowerPoint API 1.10) ----

/** True when this PowerPoint can read a slide's theme colors. */
export function canReadDeckTheme(): boolean {
  try {
    return Office.context.requirements.isSetSupported("PowerPointApi", "1.10");
  } catch {
    return false;
  }
}

const deckColorNames = ["Dark1", "Light1", "Dark2", "Light2", "Accent1", "Accent2", "Accent3", "Accent4", "Accent5", "Accent6"] as const;
const titleTypes = ["Title", "CenterTitle"];

/**
 * Reads the selected slide's theme colors, solid background color and title font, and turns
 * them into a stage theme. Returns null when this PowerPoint doesn't support it.
 * The title font comes from the slide's title box, or else its layout's or slide master's.
 */
export async function readDeckTheme(): Promise<StageTheme | null> {
  if (!canReadDeckTheme()) return null;
  try {
    return await PowerPoint.run(async (ctx) => {
      const selected = ctx.presentation.getSelectedSlides();
      selected.load("items");
      await ctx.sync();
      const slide = selected.items[0];
      if (!slide) return null;

      const results = deckColorNames.map((n) => slide.themeColorScheme.getThemeColor(n));
      const fill = slide.background.fill;
      fill.load("type");
      const solid = fill.getSolidFillOrNullObject();
      solid.load("color,transparency");
      await ctx.sync();

      const colors: Partial<DeckColors> = {};
      deckColorNames.forEach((n, i) => {
        colors[(n.charAt(0).toLowerCase() + n.slice(1)) as keyof DeckColors] = results[i].value;
      });
      const background = fill.type === "Solid" && !solid.isNullObject && (solid.transparency ?? 0) < 0.5 ? solid.color : null;

      let font: string | null = null;
      for (const shapes of [slide.shapes, slide.layout.shapes, slide.slideMaster.shapes]) {
        try {
          shapes.load("items/type");
          await ctx.sync();
          const placeholders = shapes.items.filter((s) => s.type === "Placeholder");
          placeholders.forEach((s) => s.placeholderFormat.load("type"));
          await ctx.sync();
          const title = placeholders.find((s) => titleTypes.includes(s.placeholderFormat.type));
          if (!title) continue;
          const f = title.textFrame.textRange.font;
          f.load("name");
          await ctx.sync();
          if (f.name && !f.name.startsWith("+")) {
            font = f.name;
            break;
          }
        } catch {
          // Try the next level (layout, then slide master).
        }
      }
      return themeFromDeck(colors, background, font);
    });
  } catch {
    return null;
  }
}

// ---- Sign-in token (kept in this browser's storage, never in the presentation file) ----

const TOKEN_KEY = "polly_addin_token";
const TENANT_KEY = "polly_addin_tenant";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}
export function getTenantId(): string | null {
  try {
    return localStorage.getItem(TENANT_KEY);
  } catch {
    return null;
  }
}
export function setTenantId(id: string | null) {
  try {
    if (id) localStorage.setItem(TENANT_KEY, id);
    else localStorage.removeItem(TENANT_KEY);
  } catch {}
}

/** Headers for Polly API calls from the add-in. */
export function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  const t = getToken();
  if (t) h.Authorization = `Bearer ${t}`;
  const tenant = getTenantId();
  if (tenant) h["x-polly-tenant"] = tenant;
  return h;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string; code?: string }> {
  try {
    const res = await fetch(path, { ...init, cache: "no-store", headers: { ...(init.headers ?? {}), ...authHeaders() } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error ?? "Something went wrong.", code: data.code };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, error: "No connection to Polly." };
  }
}

/** Opens Polly's sign-in page in an Office dialog and resolves with the add-in token. */
export function signInWithDialog(): Promise<string | null> {
  return new Promise((resolve) => {
    const url = `${window.location.origin}/addin/signin`;
    Office.context.ui.displayDialogAsync(url, { height: 70, width: 35, promptBeforeOpen: false }, (r) => {
      if (r.status !== Office.AsyncResultStatus.Succeeded) return resolve(null);
      const dialog = r.value;
      dialog.addEventHandler(Office.EventType.DialogMessageReceived, (arg) => {
        try {
          const msg = JSON.parse((arg as { message: string }).message);
          dialog.close();
          resolve(msg.type === "polly-token" && typeof msg.token === "string" ? msg.token : null);
        } catch {
          dialog.close();
          resolve(null);
        }
      });
      dialog.addEventHandler(Office.EventType.DialogEventReceived, () => resolve(null));
    });
  });
}
