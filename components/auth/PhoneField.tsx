"use client";

import { colors, radius } from "@/lib/theme";
import { COUNTRIES } from "@/lib/countries";
import { inputStyle } from "@/components/auth/AuthParts";

// Optional phone number: a country picker (default UAE, +971) and the
// number. The server turns it into E.164 (+971501234567).

export function PhoneField({
  country,
  number,
  onCountry,
  onNumber,
}: {
  country: string;
  number: string;
  onCountry: (code: string) => void;
  onNumber: (n: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", textAlign: "left" }}>
      <span style={{ fontSize: "0.85rem", fontWeight: 800 }}>
        Phone <span style={{ fontWeight: 600, opacity: 0.6 }}>(optional)</span>
      </span>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <select
          aria-label="Country code"
          value={country}
          onChange={(e) => onCountry(e.target.value)}
          style={{ ...inputStyle, width: "8.5rem", flex: "0 0 auto", padding: "0.75rem 0.5rem", borderRadius: radius.iconSquare, background: colors.white }}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} +{c.dial} · {c.name}
            </option>
          ))}
        </select>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          aria-label="Phone number"
          placeholder="50 123 4567"
          value={number}
          onChange={(e) => onNumber(e.target.value)}
          style={inputStyle}
        />
      </div>
    </div>
  );
}

export function ConsentBoxes({
  contact,
  marketing,
  onContact,
  onMarketing,
}: {
  contact: boolean;
  marketing: boolean;
  onContact: (v: boolean) => void;
  onMarketing: (v: boolean) => void;
}) {
  const row = { display: "flex", alignItems: "flex-start", gap: "0.55rem", fontWeight: 600, fontSize: "0.88rem", textAlign: "left" as const, cursor: "pointer", lineHeight: 1.4 };
  const box = { width: 18, height: 18, marginTop: 1, flex: "0 0 auto", accentColor: colors.orange };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
      <label style={row}>
        <input type="checkbox" data-consent="contact" checked={contact} onChange={(e) => onContact(e.target.checked)} style={box} />
        Ritmo may contact me about my account on WhatsApp or SMS.
      </label>
      <label style={row}>
        <input type="checkbox" data-consent="marketing" checked={marketing} onChange={(e) => onMarketing(e.target.checked)} style={box} />
        Send me Ritmo news and offers.
      </label>
    </div>
  );
}
