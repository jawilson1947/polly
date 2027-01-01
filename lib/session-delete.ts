/** Rules and wording for deleting a session. No server imports, so the console can use it too. */

export type SessionStatus = "lobby" | "live" | "ended";

/** Who may delete a session or reopen it. Organization admins may for any session; facilitators only the ones they started. */
export function mayDeleteSession(role: "admin" | "facilitator", userId: number, startedBy: number | null): boolean {
  return role === "admin" || startedBy === userId;
}

/** Waiting and ended sessions can be deleted. A live one must be ended first. */
export function isDeletable(status: SessionStatus): boolean {
  return status !== "live";
}

/** The warning shown before a session is deleted. */
export function deleteSessionWarning(s: {
  code: string;
  status: SessionStatus;
  startedAt: Date | null;
  joined: number;
  collectsNames: boolean;
}): string {
  const when = s.startedAt ? ` from ${s.startedAt.toISOString().slice(0, 10)}` : "";
  const people = `${s.joined} participant${s.joined === 1 ? "" : "s"}`;
  const names = s.collectsNames ? ", including names and emails," : "";
  let what: string;
  if (s.joined === 0) what = "Nobody has joined it.";
  else if (s.status === "lobby") what = `It hasn't started yet, but ${people} joined. They'll be disconnected and removed${s.collectsNames ? ", including names and emails" : ""}.`;
  else what = `This permanently removes ${people}${names} and all of their answers.`;
  return `Delete session ${s.code}${when}? ${what} This can't be undone.`;
}
