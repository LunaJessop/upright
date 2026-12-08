import { COMMENTS_MAX, FEEDBACK_QUESTIONS } from "@/lib/feedback";
import { brutalChrome, inputClass } from "@/lib/chrome";

function RatingScale({ question, value, error, disabled, onChange }) {
  const promptId = `feedback-${question.key}-label`;
  return (
    <fieldset className="mt-5 border-0 p-0 first:mt-0">
      <legend id={promptId} className="text-sm font-black leading-snug">
        {question.prompt}
      </legend>
      <div className="mt-2 flex items-end justify-between gap-2 text-[10px] font-bold uppercase tracking-wide text-nv-ink/55">
        <span>{question.low}</span>
        <span>{question.high}</span>
      </div>
      <div
        role="group"
        aria-labelledby={promptId}
        className="mt-1.5 grid grid-cols-5 gap-1.5"
      >
        {[1, 2, 3, 4, 5].map((score) => {
          const selected = value === score;
          const filled = question.style === "stars" && value != null && score <= value;
          const label = question.style === "stars" ? (filled ? "★" : "☆") : String(score);
          return (
            <button
              key={score}
              type="button"
              aria-pressed={selected}
              aria-label={`${score} out of 5`}
              disabled={disabled}
              onClick={() => onChange(question.key, score)}
              className={`min-h-12 border-brutal-xs border-black text-lg font-black outline-none focus-visible:ring-2 focus-visible:ring-nv-violet disabled:cursor-not-allowed disabled:opacity-40 ${
                selected || filled ? "bg-nv-violet text-white" : "bg-nv-paper text-nv-ink"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      {error && value != null ? (
        <p className="mt-1.5 text-xs font-semibold text-red-700">{error}</p>
      ) : null}
    </fieldset>
  );
}

export function FeedbackThanks({ onAnother }) {
  return (
    <section className={`${brutalChrome} bg-nv-paper px-4 py-5 sm:px-5`}>
      <h2 className="text-xl font-black uppercase leading-tight">Thank you</h2>
      <p className="mt-2 text-sm font-medium leading-relaxed">
        We got your note. It helps us make Upright better for handmakers.
      </p>
      <button
        type="button"
        onClick={onAnother}
        className="mt-4 border-brutal-xs border-black bg-nv-paper px-4 py-3 text-xs font-black uppercase tracking-wide"
      >
        Send another
      </button>
    </section>
  );
}

export default function FeedbackForm({
  senderLine,
  values,
  errors = {},
  formError = "",
  canSubmit = false,
  submitting = false,
  readOnly = false,
  readOnlyMessage = "",
  onChange,
  onSubmit,
}) {
  const comments = typeof values.comments === "string" ? values.comments : "";
  const ratingsMissing = FEEDBACK_QUESTIONS.some((question) => values[question.key] == null);

  return (
    <form
      className={`${brutalChrome} bg-nv-paper px-4 py-5 sm:px-5`}
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmit || submitting || readOnly) return;
        onSubmit?.();
      }}
    >
      <p className="text-sm font-semibold leading-relaxed">{senderLine}</p>
      <p className="mt-1 text-xs font-medium text-nv-ink/70">
        The date is recorded automatically.
      </p>
      {readOnly && readOnlyMessage ? (
        <p className="mt-3 border-brutal-xs border-black bg-nv-purple-muted px-3 py-2 text-sm font-semibold">
          {readOnlyMessage}
        </p>
      ) : null}

      {FEEDBACK_QUESTIONS.map((question) => (
        <RatingScale
          key={question.key}
          question={question}
          value={values[question.key]}
          error={errors[question.key]}
          disabled={readOnly || submitting}
          onChange={onChange}
        />
      ))}

      <div className="mt-5">
        <label htmlFor="feedback-comments" className="text-sm font-black leading-snug">
          Anything else? Thoughts, ideas, or features you&apos;d like
        </label>
        <textarea
          id="feedback-comments"
          name="comments"
          rows={6}
          maxLength={COMMENTS_MAX}
          value={comments}
          disabled={readOnly || submitting}
          aria-invalid={errors.comments ? "true" : undefined}
          aria-describedby="feedback-comments-count"
          onChange={(event) => onChange?.("comments", event.target.value)}
          className={`${inputClass} mt-2 min-h-32 resize-y leading-relaxed disabled:cursor-not-allowed disabled:opacity-40`}
        />
        <p
          id="feedback-comments-count"
          className={`mt-1 text-right text-xs font-semibold ${
            comments.length > COMMENTS_MAX ? "text-red-700" : "text-nv-ink/55"
          }`}
        >
          {comments.length.toLocaleString("en-US")} / {COMMENTS_MAX.toLocaleString("en-US")}
        </p>
        {errors.comments ? (
          <p className="mt-1 text-xs font-semibold text-red-700">{errors.comments}</p>
        ) : null}
      </div>

      {formError ? (
        <p className="mt-4 border-brutal-xs border-black bg-red-100 px-3 py-2 text-sm font-semibold">
          {formError}
        </p>
      ) : null}
      {!formError && ratingsMissing && !readOnly ? (
        <p className="mt-4 text-xs font-semibold text-nv-ink/60">
          Choose a rating for each question to send.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={!canSubmit || submitting || readOnly}
        className="mt-4 w-full border-brutal-xs border-black bg-nv-violet px-4 py-3 text-sm font-black uppercase tracking-wide text-white disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
      >
        {submitting ? "Sending…" : "Send feedback"}
      </button>
    </form>
  );
}
