/** In-app feedback survey. The server owns company, user, and the date. */

export const COMMENTS_MAX = 5000;

export const FEEDBACK_STATUSES = Object.freeze(["new", "reviewed", "archived"]);

export const FEEDBACK_FILTERS = Object.freeze(["new", "reviewed", "archived"]);

export const RATING_KEYS = Object.freeze([
  "overall_rating",
  "likely_to_use",
  "likely_to_share",
]);

export const FEEDBACK_QUESTIONS = Object.freeze([
  {
    key: "overall_rating",
    prompt: "Overall, how would you rate Upright?",
    low: "Needs work",
    high: "Excellent",
    style: "stars",
  },
  {
    key: "likely_to_use",
    prompt: "How likely are you to keep using Upright?",
    low: "Not likely",
    high: "Very likely",
    style: "numbers",
  },
  {
    key: "likely_to_share",
    prompt: "How likely are you to recommend Upright to other handmakers?",
    low: "Not likely",
    high: "Very likely",
    style: "numbers",
  },
]);

export const RATING_SHORT = Object.freeze({
  overall_rating: "Overall",
  likely_to_use: "Keep using",
  likely_to_share: "Recommend",
});

export const EMPTY_FEEDBACK = Object.freeze({
  overall_rating: null,
  likely_to_use: null,
  likely_to_share: null,
  comments: "",
});

const FILTERS = new Set(["new", "reviewed", "archived", "all"]);
const DENVER = "America/Denver";

export function ratingError(value) {
  if (value == null || value === "") return "Choose a rating.";
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) {
    return "Choose a number from 1 to 5.";
  }
  return null;
}

export function commentsError(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return "The note has to be text.";
  if (value.length > COMMENTS_MAX) {
    return `Keep the note to ${COMMENTS_MAX.toLocaleString("en-US")} characters or fewer.`;
  }
  return null;
}

/**
 * Ratings are required. The note is optional.
 * The body never includes company, user, or date — the server fills those.
 */
export function validateFeedback(input = {}) {
  const errors = {};
  for (const key of RATING_KEYS) {
    const message = ratingError(input?.[key]);
    if (message) errors[key] = message;
  }
  const note = commentsError(input?.comments);
  if (note) errors.comments = note;

  const ok = Object.keys(errors).length === 0;
  let body = null;
  if (ok) {
    body = {
      overall_rating: input.overall_rating,
      likely_to_use: input.likely_to_use,
      likely_to_share: input.likely_to_share,
    };
    if (typeof input.comments === "string" && input.comments.trim() !== "") {
      body.comments = input.comments.trim();
    }
  }

  const message = ok
    ? ""
    : errors.overall_rating ||
      errors.likely_to_use ||
      errors.likely_to_share ||
      errors.comments ||
      "Check the form and try again.";

  return { ok, errors, body, message };
}

export function feedbackSenderLine({ name, company } = {}) {
  const who = String(name ?? "").trim() || "you";
  const shop = String(company ?? "").trim() || "your shop";
  return `Sending as ${who} at ${shop}`;
}

export function feedbackErrorMessage(error) {
  if (error?.status === 429) {
    return "You've sent a few notes recently. Please wait a little while and try again.";
  }
  if (error?.status === 400) {
    return error.message || "Check the ratings and the note, then try again.";
  }
  return error?.message || "We couldn't send that. Please try again.";
}

export function feedbackUpdateErrorMessage(error) {
  if (error?.status === 404) return "That note is no longer here.";
  if (error?.status === 400) return error.message || "That status isn't one we can set.";
  return error?.message || "Couldn't update that note. It was put back.";
}

/** Query string for GET /api/admin/feedback. Empty means the server default. */
export function feedbackListQuery(status) {
  const value = String(status ?? "").trim();
  if (!FILTERS.has(value)) return "";
  return `status=${encodeURIComponent(value)}`;
}

export function feedbackStatusLabel(status) {
  if (status === "reviewed") return "Reviewed";
  if (status === "archived") return "Archived";
  if (status === "all") return "All";
  return "New";
}

export function feedbackEmptyCopy(status) {
  if (status === "reviewed") return "Nothing has been marked reviewed.";
  if (status === "archived") return "Nothing is archived.";
  if (status === "all") return "No feedback yet.";
  return "No new feedback. When a shop sends a note, it shows up here.";
}

export function normalizeFeedbackCounts(counts) {
  const number = (key) => {
    const value = Number(counts?.[key]);
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.trunc(value);
  };
  return {
    new: number("new"),
    reviewed: number("reviewed"),
    archived: number("archived"),
  };
}

/** Dates in the admin list read in America/Denver. */
export function formatFeedbackWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DENVER,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
    .format(date)
    .replaceAll("\u202f", " ");
}

export function averageRatings(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return null;
  const summary = {};
  for (const key of RATING_KEYS) {
    const values = list
      .map((row) => row?.[key])
      .filter((value) => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5);
    if (values.length === 0) {
      summary[key] = null;
      continue;
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    summary[key] = Math.round(mean * 10) / 10;
  }
  return summary;
}

export function formatAverage(value) {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return value.toFixed(1);
}

export function feedbackVisible(filter, status) {
  if (!filter || filter === "all") return true;
  return status === filter;
}

/** Checked "Mark reviewed" goes back to new. Anything else waiting is marked reviewed. */
export function reviewToggleStatus(row) {
  return row?.status === "reviewed" ? "new" : "reviewed";
}

/** Unarchive returns to reviewed when that note was reviewed, otherwise to new. */
export function unarchiveStatus(row) {
  return row?.reviewed_at ? "reviewed" : "new";
}

export function applyFeedbackStatus(row, status, now) {
  if (!FEEDBACK_STATUSES.includes(status)) {
    throw new Error("Unknown feedback status");
  }
  const stamp = now || new Date().toISOString();
  if (status === "new") {
    return { ...row, status: "new", reviewed_at: null, archived_at: null };
  }
  if (status === "reviewed") {
    return {
      ...row,
      status: "reviewed",
      reviewed_at: row?.reviewed_at || stamp,
      archived_at: null,
    };
  }
  return {
    ...row,
    status: "archived",
    reviewed_at: row?.reviewed_at ?? null,
    archived_at: row?.archived_at || stamp,
  };
}

/**
 * Optimistic list update. Rows that leave the current filter drop out.
 * Counts move with the status. The previous list is left untouched.
 */
export function moveFeedback(state, id, nextStatus, now) {
  const feedback = Array.isArray(state?.feedback) ? state.feedback : [];
  const counts = normalizeFeedbackCounts(state?.counts);
  if (!FEEDBACK_STATUSES.includes(nextStatus)) {
    return { feedback, counts, changed: false };
  }
  const index = feedback.findIndex((row) => row && row.id === id);
  if (index === -1) return { feedback, counts, changed: false };
  const current = feedback[index];
  if (current.status === nextStatus) return { feedback, counts, changed: false };

  const updated = applyFeedbackStatus(current, nextStatus, now);
  const nextCounts = { ...counts };
  if (FEEDBACK_STATUSES.includes(current.status)) {
    nextCounts[current.status] = Math.max(0, nextCounts[current.status] - 1);
  }
  nextCounts[nextStatus] += 1;

  const filter = state?.filter;
  const nextRows = [];
  for (const row of feedback) {
    if (!row || row.id !== id) {
      nextRows.push(row);
      continue;
    }
    if (feedbackVisible(filter, updated.status)) nextRows.push(updated);
  }
  return { feedback: nextRows, counts: nextCounts, changed: true };
}
