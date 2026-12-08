"use client";

import { useState } from "react";
import AdminFeedbackPanel from "@/components/AdminFeedbackPanel";
import AdminFrame from "@/components/AdminFrame";

export default function AdminFeedbackPage() {
  const [forbidden, setForbidden] = useState(false);
  return (
    <AdminFrame
      title="Feedback"
      lede="Notes from shops. New ones are waiting to be read."
      forbidden={forbidden}
    >
      <AdminFeedbackPanel onForbidden={() => setForbidden(true)} />
    </AdminFrame>
  );
}
