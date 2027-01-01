import {
  bigint,
  boolean,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  smallint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** BIGINT UNSIGNED AUTO_INCREMENT primary key. */
const id = () => bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();
/** BIGINT UNSIGNED column for foreign keys. */
const ref = (name: string) => bigint(name, { mode: "number", unsigned: true });
/** DATETIME(3) stored in UTC. */
const ts = (name: string) => datetime(name, { mode: "date", fsp: 3 });
const createdAt = () => ts("created_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());

import { answerTypes, registrationModes, tenantRoles } from "../lib/constants";
import type { StageTheme } from "../lib/themes";
export { answerTypes, registrationModes, tenantRoles };
export type { TenantRole } from "../lib/constants";

// ---------------------------------------------------------------------------
// Platform: plans, tenants, users
// ---------------------------------------------------------------------------

/** Not used: prices are in lib/billing-rules.ts. Kept, with the tenants' stripe_* columns, for a later cleanup migration. */
export const plans = mysqlTable("plans", {
  id: id(),
  name: varchar("name", { length: 100 }).notNull(),
  stripePriceMonthlyId: varchar("stripe_price_monthly_id", { length: 100 }),
  stripePriceAnnualId: varchar("stripe_price_annual_id", { length: 100 }),
  limits: json("limits").$type<Record<string, number>>(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Organizations. Created only by the platform owner. */
export const tenants = mysqlTable(
  "tenants",
  {
    id: id(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    status: mysqlEnum("status", ["active", "past_due", "suspended", "closed"]).notNull().default("active"),
    planId: ref("plan_id").references(() => plans.id),
    billingInterval: mysqlEnum("billing_interval", ["monthly", "annual"]),
    stripeCustomerId: varchar("stripe_customer_id", { length: 100 }),
    stripeSubscriptionId: varchar("stripe_subscription_id", { length: 100 }),
    settings: json("settings").$type<TenantSettings>(),
    /** Free forever: no trial, reminders or suspension. */
    isComplimentary: boolean("is_complimentary").notNull().default(false),
    /** End of the free trial. Null until billing is switched on (see ensureTrial). */
    trialEndsAt: ts("trial_ends_at"),
    /** Paid up to this moment. */
    paidThrough: ts("paid_through"),
    /** Set when billing (not the platform owner) suspended the organization, so a payment can lift it. */
    billingSuspendedAt: ts("billing_suspended_at"),
    /** Raised to replace the forwardable payment link; the link is signed with it. */
    payLinkVersion: int("pay_link_version", { unsigned: true }).notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("tenants_slug_uq").on(t.slug), index("tenants_stripe_customer_idx").on(t.stripeCustomerId)],
);

export type TenantSettings = {
  defaultRegistrationMode?: (typeof registrationModes)[number];
  defaultThemeId?: number;
  privacyNotice?: string;
};

export const paymentMethods = ["clover", "check", "cash", "other"] as const;

/** One row per checkout or manually recorded payment. */
export const payments = mysqlTable(
  "payments",
  {
    id: id(),
    tenantId: ref("tenant_id")
      .notNull()
      .references(() => tenants.id),
    billingInterval: mysqlEnum("billing_interval", ["monthly", "annual"]).notNull(),
    amountCents: int("amount_cents", { unsigned: true }).notNull(),
    method: mysqlEnum("method", paymentMethods).notNull(),
    status: mysqlEnum("status", ["pending", "paid", "declined", "expired", "refunded"]).notNull().default("pending"),
    /** Clover's checkout session; its webhook refers to this. */
    cloverSessionId: varchar("clover_session_id", { length: 100 }),
    cloverPaymentId: varchar("clover_payment_id", { length: 100 }),
    /** The time this payment bought. Set when it's paid. */
    periodStart: ts("period_start"),
    periodEnd: ts("period_end"),
    /** Who asked for the receipt, when it isn't an admin (payment link). */
    receiptEmail: varchar("receipt_email", { length: 254 }),
    /** Null when someone paid through the payment link. */
    createdBy: ref("created_by").references(() => users.id, { onDelete: "set null" }),
    note: varchar("note", { length: 300 }),
    paidAt: ts("paid_at"),
    refundedAt: ts("refunded_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("payments_clover_session_uq").on(t.cloverSessionId),
    uniqueIndex("payments_clover_payment_uq").on(t.cloverPaymentId),
    index("payments_tenant_idx").on(t.tenantId, t.createdAt),
  ],
);

/** The platform owner's $1 payments that prove Clover is connected. Never linked to an organization. */
export const cloverTests = mysqlTable(
  "clover_tests",
  {
    id: id(),
    cloverSessionId: varchar("clover_session_id", { length: 100 }),
    cloverPaymentId: varchar("clover_payment_id", { length: 100 }),
    status: mysqlEnum("status", ["pending", "approved", "declined"]).notNull().default("pending"),
    /** When Clover's signed webhook arrived. */
    confirmedAt: ts("confirmed_at"),
    createdBy: ref("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("clover_tests_session_uq").on(t.cloverSessionId)],
);

/** Reminders already sent, so each goes out once per due date. */
export const billingNotices = mysqlTable(
  "billing_notices",
  {
    tenantId: ref("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 40 }).notNull(),
    dueAt: ts("due_at").notNull(),
    sentAt: ts("sent_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.kind, t.dueAt] })],
);

/** People who sign in (platform owner, tenant admins, facilitators). Email + password. */
export const users = mysqlTable(
  "users",
  {
    id: id(),
    email: varchar("email", { length: 254 }).notNull(),
    name: varchar("name", { length: 200 }),
    /** Argon2id hash. Null until the user accepts their invitation and sets a password. */
    passwordHash: varchar("password_hash", { length: 255 }),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    failedLoginCount: smallint("failed_login_count", { unsigned: true }).notNull().default(0),
    lockedUntil: ts("locked_until"),
    lastLoginAt: ts("last_login_at"),
    /** Two-step sign-in: encrypted authenticator secret (set during setup, active once enabled). */
    totpSecretEnc: varchar("totp_secret_enc", { length: 255 }),
    totpEnabledAt: ts("totp_enabled_at"),
    /** Last accepted time step, so a code can't be used twice. */
    totpLastStep: bigint("totp_last_step", { mode: "number" }),
    /** SHA-256 hashes of unused one-time recovery codes. */
    recoveryCodes: json("recovery_codes").$type<string[]>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

/** One-time tokens for invitations and password resets (only the hash is stored). */
export const authTokens = mysqlTable(
  "auth_tokens",
  {
    id: id(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: mysqlEnum("purpose", ["invite", "password_reset"]).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash), index("auth_tokens_user_idx").on(t.userId)],
);

/** Signed-in browser sessions. The cookie holds a random token; only its SHA-256 is stored here. */
export const userSessions = mysqlTable(
  "user_sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    ip: varchar("ip", { length: 45 }),
    userAgent: varchar("user_agent", { length: 400 }),
    createdAt: createdAt(),
  },
  (t) => [index("user_sessions_user_idx").on(t.userId), index("user_sessions_expires_idx").on(t.expiresAt)],
);

export const tenantMembers = mysqlTable(
  "tenant_members",
  {
    tenantId: ref("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", tenantRoles).notNull().default("facilitator"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId] }), index("tenant_members_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Content: themes, polls, questions
// ---------------------------------------------------------------------------

export type ThemeTokens = {
  background?: string;
  foreground?: string;
  accent?: string;
  fontHeading?: string;
  fontBody?: string;
  logoUrl?: string;
};

export const themes = mysqlTable(
  "themes",
  {
    id: id(),
    /** Null for built-in themes available to every tenant. */
    tenantId: ref("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    tokens: json("tokens").$type<ThemeTokens>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("themes_tenant_idx").on(t.tenantId)],
);

/** A poll: a named collection of questions with a default response timer. */
export const polls = mysqlTable(
  "polls",
  {
    id: id(),
    tenantId: ref("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    themeId: ref("theme_id").references(() => themes.id, { onDelete: "set null" }),
    /** Default countdown for timed questions; it restarts each time a question is shown. */
    responseTimerSeconds: smallint("response_timer_seconds", { unsigned: true }).notNull().default(30),
    registrationMode: mysqlEnum("registration_mode", registrationModes).notNull().default("anonymous"),
    /** For the poll's permanent link, /p/{code}. Made the first time someone opens the poll's Share box. */
    inviteCode: varchar("invite_code", { length: 12 }),
    createdBy: ref("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("polls_tenant_idx").on(t.tenantId), uniqueIndex("polls_invite_code_uq").on(t.inviteCode)],
);

export type QuestionSettings = {
  /** value_text: maximum characters a participant may type. */
  maxLength?: number;
  /** value_text: accept numbers only. */
  numericOnly?: boolean;
  /** value_multi: most choices a participant may pick; absent means no limit. */
  maxPicks?: number;
};

export const questions = mysqlTable(
  "questions",
  {
    id: id(),
    pollId: ref("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    position: int("position", { unsigned: true }).notNull(),
    prompt: varchar("prompt", { length: 500 }).notNull(),
    answerType: mysqlEnum("answer_type", answerTypes).notNull(),
    timerEnabled: boolean("timer_enabled").notNull().default(true),
    /** Overrides the poll's responseTimerSeconds when set. */
    timerSeconds: smallint("timer_seconds", { unsigned: true }),
    settings: json("settings").$type<QuestionSettings>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("questions_poll_position_idx").on(t.pollId, t.position)],
);

/** Predefined choices for value_choice questions (yes_no uses fixed Yes/No). */
export const questionOptions = mysqlTable(
  "question_options",
  {
    id: id(),
    questionId: ref("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    position: int("position", { unsigned: true }).notNull(),
    label: varchar("label", { length: 200 }).notNull(),
  },
  (t) => [index("question_options_question_idx").on(t.questionId, t.position)],
);

// ---------------------------------------------------------------------------
// Live sessions, participants, responses
// ---------------------------------------------------------------------------

/** One run of a poll in front of an audience. */
export const sessions = mysqlTable(
  "sessions",
  {
    id: id(),
    tenantId: ref("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    pollId: ref("poll_id")
      .notNull()
      .references(() => polls.id),
    joinCode: varchar("join_code", { length: 12 }).notNull(),
    status: mysqlEnum("status", ["lobby", "live", "ended"]).notNull().default("lobby"),
    /** Copied from the poll at start; can be overridden for this session. */
    registrationMode: mysqlEnum("registration_mode", registrationModes).notNull().default("anonymous"),
    currentSessionQuestionId: ref("current_session_question_id"),
    questionOpenedAt: ts("question_opened_at"),
    /** Null for an untimed question. The server rejects answers after this moment. */
    questionClosesAt: ts("question_closes_at"),
    questionClosedAt: ts("question_closed_at"),
    /** Colours and title font from the PowerPoint deck (or the Polly theme chosen there), for the presenter view. */
    theme: json("theme").$type<StageTheme>(),
    /** Goes up with every change phones and screens need to see, so they can ignore one that arrives late. */
    stateVersion: int("state_version", { unsigned: true }).notNull().default(0),
    /** When the slide that opened the current question appeared, by that computer's clock (ms). Null if a person opened it. */
    slideShownAt: bigint("slide_shown_at", { mode: "number", unsigned: true }),
    startedBy: ref("started_by").references(() => users.id, { onDelete: "set null" }),
    startedAt: ts("started_at"),
    endedAt: ts("ended_at"),
    /** When an ended session was last reopened. */
    reopenedAt: ts("reopened_at"),
    /** How many times it was reopened with the answers cleared, so phones know to forget theirs. */
    clearCount: int("clear_count", { unsigned: true }).notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sessions_join_code_uq").on(t.joinCode),
    index("sessions_tenant_idx").on(t.tenantId),
    index("sessions_poll_idx").on(t.pollId),
  ],
);

export type OptionSnapshot = { id: number; label: string };

/** Snapshot of each question as it was when the session started, so later edits don't change history. */
export const sessionQuestions = mysqlTable(
  "session_questions",
  {
    id: id(),
    sessionId: ref("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    questionId: ref("question_id"),
    position: int("position", { unsigned: true }).notNull(),
    prompt: varchar("prompt", { length: 500 }).notNull(),
    answerType: mysqlEnum("answer_type", answerTypes).notNull(),
    timerEnabled: boolean("timer_enabled").notNull(),
    timerSeconds: smallint("timer_seconds", { unsigned: true }),
    options: json("options").$type<OptionSnapshot[]>(),
    settings: json("settings").$type<QuestionSettings>(),
    openedAt: ts("opened_at"),
    closedAt: ts("closed_at"),
  },
  (t) => [uniqueIndex("session_questions_position_uq").on(t.sessionId, t.position)],
);

/** A registered device in a session (anonymous by default). */
export const participants = mysqlTable(
  "participants",
  {
    id: id(),
    sessionId: ref("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    /** SHA-256 of the server-issued device ID. */
    deviceIdHash: varchar("device_id_hash", { length: 64 }).notNull(),
    /** Coarse browser/network signature; used only to flag likely duplicates. */
    fingerprintHash: varchar("fingerprint_hash", { length: 64 }),
    displayName: varchar("display_name", { length: 200 }),
    email: varchar("email", { length: 254 }),
    userAgentFamily: varchar("user_agent_family", { length: 100 }),
    joinedAt: ts("joined_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    lastSeenAt: ts("last_seen_at"),
  },
  (t) => [
    uniqueIndex("participants_session_device_uq").on(t.sessionId, t.deviceIdHash),
    index("participants_session_fp_idx").on(t.sessionId, t.fingerprintHash),
  ],
);

/**
 * One row per device per question. A resubmission while the question is open
 * replaces the answer (upsert) and increments changeCount.
 */
export const responses = mysqlTable(
  "responses",
  {
    id: id(),
    sessionId: ref("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    sessionQuestionId: ref("session_question_id")
      .notNull()
      .references(() => sessionQuestions.id, { onDelete: "cascade" }),
    participantId: ref("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "cascade" }),
    /** yes_no answers. */
    yesNo: boolean("yes_no"),
    /** value_choice answers: the option id from the session snapshot (value_multi uses response_choices). */
    optionId: ref("option_id"),
    /** value_text answers, as typed and normalized for grouping. */
    valueRaw: varchar("value_raw", { length: 500 }),
    valueNormalized: varchar("value_normalized", { length: 500 }),
    changeCount: smallint("change_count", { unsigned: true }).notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("responses_participant_question_uq").on(t.participantId, t.sessionQuestionId),
    index("responses_question_option_idx").on(t.sessionQuestionId, t.optionId),
    index("responses_question_yesno_idx").on(t.sessionQuestionId, t.yesNo),
    index("responses_question_value_idx").on(t.sessionQuestionId, t.valueNormalized),
  ],
);

/**
 * value_multi answers: one row per ticked choice. The participant's row in
 * `responses` (one per device per question) is the parent, so the number of
 * respondents is still COUNT(responses) and choices are tallied here.
 */
export const responseChoices = mysqlTable(
  "response_choices",
  {
    responseId: ref("response_id")
      .notNull()
      .references(() => responses.id, { onDelete: "cascade" }),
    /** Copied from the parent response so tallies need one indexed query. */
    sessionQuestionId: ref("session_question_id")
      .notNull()
      .references(() => sessionQuestions.id, { onDelete: "cascade" }),
    /** Option id from the session snapshot. */
    optionId: ref("option_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.responseId, t.optionId] }),
    index("response_choices_question_option_idx").on(t.sessionQuestionId, t.optionId),
  ],
);
