import { brutalChrome } from "@/lib/chrome";
import {
  FEEDBACK_FILTERS,
  RATING_KEYS,
  RATING_SHORT,
  averageRatings,
  feedbackEmptyCopy,
  feedbackStatusLabel,
  formatAverage,
  formatFeedbackWhen,
} from "@/lib/feedback";

const EMPTY_COUNTS = Object.freeze({ new: 0, reviewed: 0, archived: 0 });

function RatingPills({ row }) {
  return (
    <dl className="mt-3 flex flex-wrap gap-2">
      {RATING_KEYS.map((key) => (
        <div key={key} className="border-brutal-xs border-black bg-nv-purple-tint px-2 py-1">
          <dt className="text-[10px] font-black uppercase tracking-wide">{RATING_SHORT[key]}</dt>
          <dd className="text-sm font-black">{row[key] == null ? "—" : `${row[key]} of 5`}</dd>
        </div>
      ))}
    </dl>
  );
}

function FeedbackActions({ row, pending, onToggleReviewed, onArchive, onUnarchive }) {
  if (row.status === "archived") {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => onUnarchive(row)}
          className="border-brutal-xs border-black bg-nv-paper px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-40"
        >
          Unarchive
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label className="inline-flex min-h-11 items-center gap-2 text-xs font-bold">
        <input
          type="checkbox"
          checked={row.status === "reviewed"}
          disabled={pending}
          onChange={() => onToggleReviewed(row)}
        />
        Mark reviewed
      </label>
      <button
        type="button"
        disabled={pending}
        onClick={() => onArchive(row)}
        className="border-brutal-xs border-black bg-nv-paper px-3 py-2 text-[10px] font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-40"
      >
        Archive
      </button>
    </div>
  );
}

export default function AdminFeedbackList({
  rows = [],
  counts = EMPTY_COUNTS,
  status = "new",
  loading = false,
  error = "",
  actionError = "",
  pending = false,
  onFilter,
  onToggleReviewed,
  onArchive,
  onUnarchive,
}) {
  const averages = averageRatings(rows);

  return (
    <section className="mt-4" data-feedback-filter={status}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Feedback status">
        {FEEDBACK_FILTERS.map((filter) => {
          const on = status === filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter?.(filter)}
              className={`border-brutal-xs border-black px-3 py-2 text-[10px] font-black uppercase tracking-wide ${
                on ? "bg-nv-purple-dark" : "bg-nv-paper text-black"
              }`}
            >
              {feedbackStatusLabel(filter)} ({counts[filter] ?? 0})
            </button>
          );
        })}
      </div>

      {averages ? (
        <p className="mt-3 border-brutal-xs border-black bg-nv-green-tint px-3 py-2 text-sm font-semibold">
          Averages on this list: Overall {formatAverage(averages.overall_rating)} · Keep using{" "}
          {formatAverage(averages.likely_to_use)} · Recommend {formatAverage(averages.likely_to_share)}
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 border-brutal-xs border-black bg-red-100 px-3 py-2 text-sm font-semibold">
          {error}
        </p>
      ) : null}
      {actionError ? (
        <p className="mt-3 border-brutal-xs border-black bg-red-100 px-3 py-2 text-sm font-semibold">
          {actionError}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-3 text-xs font-bold uppercase tracking-wide text-nv-ink/55">
          Loading feedback…
        </p>
      ) : rows.length === 0 && !error ? (
        <p className={`mt-3 ${brutalChrome} bg-nv-paper px-4 py-5 text-sm font-medium`}>
          {feedbackEmptyCopy(status)}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((row) => {
            const note = typeof row.comments === "string" ? row.comments.trim() : "";
            return (
              <li
                key={row.id}
                data-feedback-id={row.id}
                className={`${brutalChrome} bg-nv-paper px-4 py-3`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-black leading-snug">
                    {row.company_name || "Unknown shop"}
                  </p>
                  <time
                    dateTime={row.created_at || undefined}
                    className="text-xs font-semibold text-nv-ink/70"
                  >
                    {formatFeedbackWhen(row.created_at)}
                  </time>
                </div>
                <p className="mt-1 text-sm font-semibold">{row.user_name || "Unknown"}</p>
                {row.user_email ? (
                  <p className="text-xs font-medium text-nv-ink/70">{row.user_email}</p>
                ) : null}
                <RatingPills row={row} />
                <p className="mt-3 whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">
                  {note || "No extra note."}
                </p>
                <FeedbackActions
                  row={row}
                  pending={pending}
                  onToggleReviewed={onToggleReviewed}
                  onArchive={onArchive}
                  onUnarchive={onUnarchive}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
