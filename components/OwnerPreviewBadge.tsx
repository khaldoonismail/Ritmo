"use client";

import { useEffect, useState } from "react";

// A small corner badge for the site owner while maintenance mode is on and
// this browser has owner preview (middleware.ts sets the ritmo_owner_on
// cookie with /preview-access?key=…). Everyone else never sees it.
export default function OwnerPreviewBadge() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(document.cookie.split("; ").some((c) => c === "ritmo_owner_on=1"));
  }, []);
  if (!on) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: 12,
        bottom: 12,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "6px 8px 6px 12px",
        borderRadius: 999,
        background: "#2B2B2B",
        color: "#fff",
        fontSize: 13,
        fontWeight: 700,
        boxShadow: "0 3px 10px rgba(0,0,0,.25)",
      }}
    >
      Owner preview · the public sees Coming Soon
      <a
        href="/preview-access?off"
        style={{ background: "#fff", color: "#2B2B2B", borderRadius: 999, padding: "3px 10px", textDecoration: "none" }}
      >
        Turn off
      </a>
    </div>
  );
}
