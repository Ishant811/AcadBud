/** Reusable labelled field for the authentication screens. */
export function AuthTextField({
  label,
  name,
  type = "text",
  value,
  onChange,
  autoComplete,
  placeholder,
  required = true,
  minLength,
  maxLength,
  inputMode,
  pattern,
  hint,
}) {
  return (
    <label className="field-label">
      {label}
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        inputMode={inputMode}
        pattern={pattern}
      />
      {hint ? <span className="form-hint">{hint}</span> : null}
    </label>
  );
}
