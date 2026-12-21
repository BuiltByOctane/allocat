"use client";

import { useState } from "react";
import { Sheet } from "@/components/kit";

/**
 * Bill log: a locked statement PDF's password. It is used on the device to
 * open the file and never stored or sent.
 */
export function PasswordSheet({
  fileName,
  wrong,
  onSubmit,
  onCancel,
}: {
  fileName: string;
  wrong: boolean;
  onSubmit(password: string): void;
  onCancel(): void;
}) {
  const [value, setValue] = useState("");
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title="Unlock the PDF"
      description={`${fileName} is locked. Banks often use your date of birth or customer ID. The password stays on this phone.`}
      actions={
        <button
          type="button"
          className="btn btn--primary"
          disabled={!value}
          onClick={() => onSubmit(value)}
        >
          Unlock
        </button>
      }
    >
      <form
        className="bill-password"
        onSubmit={(e) => {
          e.preventDefault();
          if (value) onSubmit(value);
        }}
      >
        <label className="field">
          <span className="field-label">Password</span>
          <input
            className="field-input"
            type="password"
            autoComplete="off"
            autoFocus
            placeholder="PDF password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {wrong ? (
          <p className="bill-password-error" role="alert">
            Wrong password. Try again.
          </p>
        ) : null}
      </form>
    </Sheet>
  );
}
