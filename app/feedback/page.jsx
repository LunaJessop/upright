"use client";

import { useState } from "react";
import { submitFeedback } from "@/app/api/apiHandler";
import FeedbackForm, { FeedbackThanks } from "@/components/FeedbackForm";
import { useAuth } from "@/components/AuthProvider";
import { brutalChrome } from "@/lib/chrome";
import {
  EMPTY_FEEDBACK,
  feedbackErrorMessage,
  feedbackSenderLine,
  validateFeedback,
} from "@/lib/feedback";
import { VIEW_AS_TOOLTIP } from "@/lib/viewAs";

export default function FeedbackPage() {
  const { user, impersonating } = useAuth();
  const [values, setValues] = useState({ ...EMPTY_FEEDBACK });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState(false);
  const validation = validateFeedback(values);
  const readOnly = Boolean(impersonating);

  function update(key, value) {
    setFormError("");
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit() {
    if (!validation.ok || submitting || readOnly) return;
    setSubmitting(true);
    setFormError("");
    try {
      await submitFeedback(validation.body);
      setDone(true);
    } catch (error) {
      setFormError(feedbackErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  function sendAnother() {
    setValues({ ...EMPTY_FEEDBACK });
    setFormError("");
    setDone(false);
  }

  return (
    <div className="min-h-full bg-nv-canvas px-4 py-6 text-nv-ink">
      <div className="mx-auto w-full max-w-xl">
        <header className={`mb-4 ${brutalChrome} bg-nv-violet p-5 text-white`}>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-white">
            Feedback
          </p>
          <h1 className="text-3xl font-black uppercase leading-tight">Give feedback</h1>
          <p className="mt-2 text-sm font-medium leading-relaxed text-white/90">
            Three quick ratings, and a note if you want. It helps us make Upright better for
            handmakers.
          </p>
        </header>
        {done ? (
          <FeedbackThanks onAnother={sendAnother} />
        ) : (
          <FeedbackForm
            senderLine={feedbackSenderLine({
              name: user?.name,
              company: user?.client_name,
            })}
            values={values}
            errors={validation.errors}
            formError={formError}
            canSubmit={validation.ok && !readOnly}
            submitting={submitting}
            readOnly={readOnly}
            readOnlyMessage={readOnly ? VIEW_AS_TOOLTIP : ""}
            onChange={update}
            onSubmit={() => {
              void onSubmit();
            }}
          />
        )}
      </div>
    </div>
  );
}
