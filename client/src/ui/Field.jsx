import { createContext, useContext, useId, useState } from 'react';
import './Field.css';

const FieldContext = createContext(null);

// The Field owns its control's id (set `id` on the Field, not on the control), so the label, hint and error
// can't come apart from it. group renders a <fieldset> whose <legend> is the label, for several controls.
export default function Field({
  label,
  hint,
  error,
  required = false,
  group = false,
  id,
  requiredLabel = 'required',
  className = '',
  children,
  ...props
}) {
  const autoId = useId();
  const [needsRequiredText, setNeedsRequiredText] = useState(false);
  const controlId = id ?? `${autoId}control`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = joinIds(hintId, errorId);
  const Root = group ? 'fieldset' : 'div';
  const Label = group ? 'legend' : 'label';

  return (
    <Root {...props} id={group ? controlId : undefined} className={`ui-field ${className}`} aria-describedby={group ? describedBy : undefined}>
      <Label className="ui-field__label" htmlFor={group ? undefined : controlId}>
        {label}
        {required && <span className="ui-field__required" aria-hidden="true">*</span>}
        {/* Native controls, radios included, announce their own `required`. A checkbox group can't (one checked
            box is enough), so ChipSelect asks for the word here instead. */}
        {required && needsRequiredText && <>{' '}<span className="visually-hidden">({requiredLabel})</span></>}
      </Label>
      {hint && <p id={hintId} className="ui-field__hint">{hint}</p>}
      <FieldContext.Provider
        value={{ id: group ? undefined : controlId, describedBy, invalid: Boolean(error), required, setNeedsRequiredText }}
      >
        {children}
      </FieldContext.Provider>
      {error && (
        <p id={errorId} className="ui-field__error">
          <span className="ui-field__error-mark" aria-hidden="true">!</span>
          {error}
        </p>
      )}
    </Root>
  );
}

/** The surrounding Field's state ({ id, describedBy, invalid, required, setNeedsRequiredText }), or null outside a Field. */
export function useField() {
  return useContext(FieldContext);
}

/** A single control's props with its Field's wiring added: the Field's id wins, descriptions are joined. */
export function useFieldProps(props) {
  const field = useField();
  if (!field) return props;
  return {
    ...props,
    id: field.id ?? props.id,
    'aria-describedby': joinIds(field.describedBy, props['aria-describedby']),
    'aria-invalid': field.invalid || props['aria-invalid'],
    required: field.required || props.required,
  };
}

/** Space-separated ids for aria-describedby, skipping empty ones; undefined when there are none. */
export function joinIds(...ids) {
  return ids.filter(Boolean).join(' ') || undefined;
}
