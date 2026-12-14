import { createContext, useContext, useId } from 'react';
import './Field.css';

const FieldContext = createContext(null);

// Label, hint and error around one form control. The control inside (TextInput, TextArea, Select) picks up its
// id, aria-describedby, aria-invalid and required from here, so screen readers read all of it with the control.
// group: for RadioGroup, ChipSelect or several checkboxes; renders a <fieldset> whose <legend> is the label.
// id: the control's id (a group's is on its fieldset), if you need it, e.g. for a FormError link; otherwise one is made up.
export default function Field({ label, hint, error, required = false, group = false, id, className = '', children }) {
  const autoId = useId();
  const controlId = id ?? `${autoId}control`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const Root = group ? 'fieldset' : 'div';
  const Label = group ? 'legend' : 'label';

  return (
    <Root id={group ? controlId : undefined} className={`ui-field ${className}`} aria-describedby={group ? describedBy : undefined}>
      <Label className="ui-field__label" htmlFor={group ? undefined : controlId}>
        {label}
        {/* the control's own `required` is what screen readers announce */}
        {required && <span className="ui-field__required" aria-hidden="true">*</span>}
      </Label>
      {hint && <p id={hintId} className="ui-field__hint">{hint}</p>}
      <FieldContext.Provider value={{ id: group ? undefined : controlId, describedBy, invalid: Boolean(error), required }}>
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

/** The surrounding Field's state ({ id, describedBy, invalid, required }), or null outside a Field. */
export function useField() {
  return useContext(FieldContext);
}

/** Attributes that wire a single control to its Field. Props given to the control itself win. */
export function useFieldProps() {
  const field = useField();
  if (!field) return {};
  return {
    id: field.id,
    'aria-describedby': field.describedBy,
    'aria-invalid': field.invalid || undefined,
    required: field.required || undefined,
  };
}
