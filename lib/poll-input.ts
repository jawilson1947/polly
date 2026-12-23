import { z } from "zod";
import { answerTypes, isChoiceType, registrationModes } from "./constants";

/** Limits shared by the editor UI and server validation. */
export const LIMITS = {
  timerMin: 5,
  timerMax: 3600,
  questionsMax: 100,
  optionsMin: 2,
  optionsMax: 20,
  typedMaxLength: 500,
} as const;

const timer = z.coerce.number().int().min(LIMITS.timerMin).max(LIMITS.timerMax);

export const optionInput = z.object({
  label: z.string().trim().min(1, "Every choice needs text.").max(200, "Choices can be up to 200 characters."),
});

export const questionInput = z
  .object({
    prompt: z.string().trim().min(1, "Every question needs text.").max(500, "Questions can be up to 500 characters."),
    answerType: z.enum(answerTypes),
    timerEnabled: z.boolean(),
    /** Null means "use the poll's timer". */
    timerSeconds: timer.nullable(),
    options: z.array(optionInput).max(LIMITS.optionsMax),
    maxLength: z.coerce.number().int().min(1).max(LIMITS.typedMaxLength).default(100),
    numericOnly: z.boolean().default(false),
    /** value_multi: most choices a participant may pick. Null means no limit. */
    maxPicks: z.coerce.number().int().min(1, "'Pick up to' must be at least 1.").nullable().default(null),
  })
  .superRefine((q, ctx) => {
    if (isChoiceType(q.answerType)) {
      if (q.options.length < LIMITS.optionsMin) {
        ctx.addIssue({ code: "custom", path: ["options"], message: `A choice question needs at least ${LIMITS.optionsMin} choices.` });
      }
      const seen = new Set<string>();
      for (const o of q.options) {
        const key = o.label.toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({ code: "custom", path: ["options"], message: `The choice "${o.label}" is listed twice.` });
          break;
        }
        seen.add(key);
      }
    }
    if (q.answerType === "value_multi" && q.maxPicks !== null && q.maxPicks > q.options.length) {
      ctx.addIssue({ code: "custom", path: ["maxPicks"], message: "'Pick up to' can't be more than the number of choices." });
    }
  });

export const pollInput = z.object({
  name: z.string().trim().min(1, "Give the poll a name.").max(200, "Poll names can be up to 200 characters."),
  responseTimerSeconds: timer,
  registrationMode: z.enum(registrationModes),
  questions: z.array(questionInput).max(LIMITS.questionsMax, `A poll can have up to ${LIMITS.questionsMax} questions.`),
});

export type PollInput = z.infer<typeof pollInput>;
export type QuestionInput = z.infer<typeof questionInput>;

/** Turns zod issues into one readable message, naming the question number. */
export function describeIssues(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Please check the poll and try again.";
  const [first, index] = issue.path;
  if (first === "questions" && typeof index === "number") return `Question ${index + 1}: ${issue.message}`;
  return issue.message;
}

/** The effective countdown for a question, or null when it's untimed. */
export function effectiveTimer(poll: { responseTimerSeconds: number }, q: { timerEnabled: boolean; timerSeconds: number | null }): number | null {
  return q.timerEnabled ? (q.timerSeconds ?? poll.responseTimerSeconds) : null;
}

/** The pick limit worth storing: null when there is none or it allows every choice anyway. */
export function effectiveMaxPicks(q: { answerType: string; maxPicks?: number | null; options: unknown[] }): number | null {
  if (q.answerType !== "value_multi" || q.maxPicks == null) return null;
  return q.maxPicks >= q.options.length ? null : q.maxPicks;
}
