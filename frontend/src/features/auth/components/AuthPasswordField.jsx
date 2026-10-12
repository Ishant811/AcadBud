import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Shared password input with a keyboard-accessible visibility toggle. */
export function AuthPasswordField({
  label = "Password",
  name = "password",
  value,
  onChange,
  autoComplete = "current-password",
  placeholder = "Your password",
  minLength = 8,
  maxLength = 128,
  required = true,
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field-label">
      {label}
      <div className="password-wrap">
        <input
          type={visible ? "text" : "password"}
          name={name}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={minLength}
          maxLength={maxLength}
          required={required}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="auth-password-toggle"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
    </label>
  );
}
