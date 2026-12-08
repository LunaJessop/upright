"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { listAdminFeedback, updateAdminFeedbackStatus } from "@/app/api/apiHandler";
import AdminFeedbackList from "@/components/AdminFeedbackList";
import { useAuth } from "@/components/AuthProvider";
import { isForbiddenError } from "@/lib/adminCustomers";
import {
  feedbackUpdateErrorMessage,
  moveFeedback,
  normalizeFeedbackCounts,
  reviewToggleStatus,
  unarchiveStatus,
} from "@/lib/feedback";

const EMPTY_COUNTS = Object.freeze({ new: 0, reviewed: 0, archived: 0 });

export default function AdminFeedbackPanel({ onForbidden }) {
  const { isPlatformAdmin, loading: authLoading } = useAuth();
  const reportForbidden = useEffectEvent(() => {
    onForbidden?.();
  });
  const [status, setStatus] = useState("new");
  const [feedback, setFeedback] = useState([]);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);
  const statusRef = useRef("new");

  const requestKey = authLoading || !isPlatformAdmin ? "" : status;
  const [seenKey, setSeenKey] = useState(requestKey);
  if (seenKey !== requestKey) {
    setSeenKey(requestKey);
    if (requestKey) {
      setLoading(true);
      setError("");
      setActionError("");
      setFeedback([]);
    }
  }

  useEffect(() => {
    if (!requestKey) return undefined;
    let cancelled = false;
    listAdminFeedback({ status: requestKey })
      .then((data) => {
        if (cancelled) return;
        setFeedback(Array.isArray(data?.feedback) ? data.feedback : []);
        setCounts(normalizeFeedbackCounts(data?.counts));
      })
      .catch((err) => {
        if (cancelled) return;
        setFeedback([]);
        setCounts(EMPTY_COUNTS);
        if (isForbiddenError(err)) reportForbidden();
        else setError(err?.message || "Failed to load feedback.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  async function apply(row, nextStatus) {
    if (pending) return;
    const snapshot = { feedback, counts };
    const next = moveFeedback(
      { feedback, counts, filter: status },
      row.id,
      nextStatus,
      new Date().toISOString()
    );
    if (!next.changed) return;
    const started = statusRef.current;
    setPending(true);
    setActionError("");
    setFeedback(next.feedback);
    setCounts(next.counts);
    try {
      const data = await updateAdminFeedbackStatus(row.id, nextStatus);
      if (statusRef.current !== started) return;
      const saved = data?.feedback;
      if (saved && saved.status === started) {
        setFeedback((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      }
    } catch (err) {
      if (statusRef.current === started) {
        setFeedback(snapshot.feedback);
        setCounts(snapshot.counts);
      }
      if (isForbiddenError(err)) onForbidden?.();
      else if (statusRef.current === started) setActionError(feedbackUpdateErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <AdminFeedbackList
      rows={feedback}
      counts={counts}
      status={status}
      loading={loading}
      error={error}
      actionError={actionError}
      pending={pending}
      onFilter={(next) => {
        if (next === statusRef.current) return;
        statusRef.current = next;
        setStatus(next);
      }}
      onToggleReviewed={(row) => apply(row, reviewToggleStatus(row))}
      onArchive={(row) => apply(row, "archived")}
      onUnarchive={(row) => apply(row, unarchiveStatus(row))}
    />
  );
}
