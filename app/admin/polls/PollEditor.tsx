"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LIMITS, type PollInput, type QuestionInput } from "@/lib/poll-input";
import { isChoiceType } from "@/lib/constants";
import { savePollAction } from "../actions";

type Draft = PollInput;
type Q = QuestionInput;

const TYPE_LABELS: Record<Q["answerType"], string> = {
  yes_no: "Yes / No",
  value_choice: "Choices (pick one)",
  value_multi: "Choices (pick several)",
  value_text: "Typed answer",
};

const REG_LABELS: Record<Draft["registrationMode"], string> = {
  anonymous: "Anonymous (no details asked)",
  name: "Ask for name",
  name_email: "Ask for name and email",
  verified: "Verified email (coming later)",
};

function newQuestion(): Q {
  return { prompt: "", answerType: "yes_no", timerEnabled: true, timerSeconds: null, options: [], maxLength: 100, numericOnly: false, maxPicks: null };
}

const EMPTY: Draft = { name: "", responseTimerSeconds: 30, registrationMode: "anonymous", questions: [newQuestion()] };

export function PollEditor({ pollId, initial }: { pollId: number | null; initial: Draft | null }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(initial ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setSaved(false);
  };
  const updateQ = (i: number, patch: Partial<Q>) =>
    update({ questions: draft.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  const moveQ = (i: number, dir: -1 | 1) => {
    const qs = [...draft.questions];
    const j = i + dir;
    if (j < 0 || j >= qs.length) return;
    [qs[i], qs[j]] = [qs[j], qs[i]];
    update({ questions: qs });
  };
  const removeQ = (i: number) => update({ questions: draft.questions.filter((_, j) => j !== i) });
  const addQ = () => update({ questions: [...draft.questions, newQuestion()] });

  const setType = (i: number, answerType: Q["answerType"]) => {
    const q = draft.questions[i];
    const options = isChoiceType(answerType) && q.options.length === 0 ? [{ label: "" }, { label: "" }] : q.options;
    updateQ(i, { answerType, options });
  };

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await savePollAction(pollId, draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDirty(false);
      setSaved(true);
      if (pollId === null) router.replace(`/admin/polls/${result.pollId}`);
      else router.refresh();
    });
  };

  return (
    <div className="stack">
      <section className="card stack">
        <div className="editor-settings">
          <label>
            Poll name
            <input value={draft.name} maxLength={200} onChange={(e) => update({ name: e.target.value })} placeholder="e.g. Board meeting check-in" />
          </label>
          <label>
            <span>Timer per question <span className="hint">(seconds)</span></span>
            <input
              type="number"
              min={LIMITS.timerMin}
              max={LIMITS.timerMax}
              value={draft.responseTimerSeconds}
              onChange={(e) => update({ responseTimerSeconds: Number(e.target.value) })}
            />
          </label>
          <label>
            Participants
            <select value={draft.registrationMode} onChange={(e) => update({ registrationMode: e.target.value as Draft["registrationMode"] })}>
              {Object.entries(REG_LABELS).map(([v, label]) => (
                <option key={v} value={v} disabled={v === "verified"}>{label}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="small muted">The timer restarts each time a question is shown. You can turn it off or change its length for any question.</p>
      </section>

      {draft.questions.length === 0 && <p className="empty">No questions yet.</p>}

      {draft.questions.map((q, i) => (
        <section key={i} className="question" aria-label={`Question ${i + 1}`}>
          <div className="question-head">
            <span className="question-num">{i + 1}.</span>
            <select value={q.answerType} onChange={(e) => setType(i, e.target.value as Q["answerType"])} aria-label="Answer type">
              {Object.entries(TYPE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
            <div className="question-tools">
              <button type="button" className="btn-icon" onClick={() => moveQ(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
              <button type="button" className="btn-icon" onClick={() => moveQ(i, 1)} disabled={i === draft.questions.length - 1} aria-label="Move down">↓</button>
              <button type="button" className="btn-icon" onClick={() => removeQ(i)} aria-label="Delete question">✕</button>
            </div>
          </div>

          <label>
            <span className="sr-only">Question text</span>
            <input value={q.prompt} maxLength={500} placeholder="Type the question" onChange={(e) => updateQ(i, { prompt: e.target.value })} />
          </label>

          {isChoiceType(q.answerType) && (
            <div className="options">
              {q.options.map((o, j) => (
                <div key={j} className="option-row">
                  <input
                    value={o.label}
                    maxLength={200}
                    placeholder={`Choice ${j + 1}`}
                    aria-label={`Choice ${j + 1}`}
                    onChange={(e) => updateQ(i, { options: q.options.map((x, k) => (k === j ? { label: e.target.value } : x)) })}
                  />
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Remove choice ${j + 1}`}
                    disabled={q.options.length <= LIMITS.optionsMin}
                    onClick={() => updateQ(i, { options: q.options.filter((_, k) => k !== j) })}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {q.options.length < LIMITS.optionsMax && (
                <div>
                  <button type="button" className="btn-link small" onClick={() => updateQ(i, { options: [...q.options, { label: "" }] })}>
                    + Add choice
                  </button>
                </div>
              )}
            </div>
          )}

          {q.answerType === "value_multi" && (
            <div className="row">
              <label className="check">
                Pick up to
                <input
                  type="number"
                  min={1}
                  max={q.options.length}
                  value={q.maxPicks ?? ""}
                  placeholder="Any"
                  aria-label="Most choices a participant may pick"
                  onChange={(e) => updateQ(i, { maxPicks: e.target.value === "" ? null : Number(e.target.value) })}
                  style={{ width: "5.5rem" }}
                />
              </label>
              <span className="small muted">
                {q.maxPicks ? `Participants can pick up to ${q.maxPicks} of ${q.options.length}.` : "Leave blank to let participants pick any number."}
              </span>
            </div>
          )}

          {q.answerType === "value_text" && (
            <div className="row">
              <label>
                Max characters
                <input
                  type="number"
                  min={1}
                  max={LIMITS.typedMaxLength}
                  value={q.maxLength}
                  onChange={(e) => updateQ(i, { maxLength: Number(e.target.value) })}
                  style={{ width: "7rem" }}
                />
              </label>
              <label className="check">
                <input type="checkbox" checked={q.numericOnly} onChange={(e) => updateQ(i, { numericOnly: e.target.checked })} />
                Numbers only
              </label>
            </div>
          )}

          <div className="row">
            <label className="check">
              <input type="checkbox" checked={q.timerEnabled} onChange={(e) => updateQ(i, { timerEnabled: e.target.checked })} />
              Timed
            </label>
            {q.timerEnabled && (
              <>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={q.timerSeconds !== null}
                    onChange={(e) => updateQ(i, { timerSeconds: e.target.checked ? draft.responseTimerSeconds : null })}
                  />
                  Own length
                </label>
                {q.timerSeconds !== null ? (
                  <label className="check">
                    <input
                      type="number"
                      min={LIMITS.timerMin}
                      max={LIMITS.timerMax}
                      value={q.timerSeconds}
                      onChange={(e) => updateQ(i, { timerSeconds: Number(e.target.value) })}
                      style={{ width: "6rem" }}
                      aria-label="Seconds for this question"
                    />
                    seconds
                  </label>
                ) : (
                  <span className="small muted">Uses the poll timer ({draft.responseTimerSeconds} s)</span>
                )}
              </>
            )}
            {!q.timerEnabled && <span className="small muted">Stays open until the facilitator closes it</span>}
          </div>
        </section>
      ))}

      {draft.questions.length < LIMITS.questionsMax && (
        <div>
          <button type="button" className="btn-secondary" onClick={addQ}>+ Add question</button>
        </div>
      )}

      <div className="editor-bar">
        <button type="button" className="btn" onClick={save} disabled={pending}>
          {pending ? "Saving…" : pollId === null ? "Create poll" : "Save changes"}
        </button>
        {error && <span className="alert alert-error" role="alert">{error}</span>}
        {saved && !dirty && !error && <span className="alert alert-ok" role="status">Saved</span>}
        {dirty && !pending && <span className="small muted">Unsaved changes</span>}
      </div>
    </div>
  );
}
