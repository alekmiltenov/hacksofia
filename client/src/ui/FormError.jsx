import Alert from './Alert.jsx';

// Summary at the top of a form after a failed submit: what went wrong, then each field's problem.
// errors: [{ message, fieldId? }]. With fieldId (the id given to that Field) the line is a link that focuses it.
export default function FormError({ title, errors = [] }) {
  return (
    <Alert tone="error" title={title}>
      {errors.length > 0 && (
        <ul>
          {errors.map((error) => (
            <li key={error.fieldId ?? error.message}>
              {error.fieldId ? (
                <a href={`#${error.fieldId}`} onClick={(e) => focusField(e, error.fieldId)}>{error.message}</a>
              ) : (
                error.message
              )}
            </li>
          ))}
        </ul>
      )}
    </Alert>
  );
}

// Focus the field ourselves: a plain #id link would change the route in the hash-router build.
function focusField(event, fieldId) {
  event.preventDefault();
  const target = document.getElementById(fieldId);
  // a group's id is on its fieldset, so focus the first choice in it
  const control = target?.matches('fieldset') ? target.querySelector('input, select, textarea') : target;
  control?.focus();
}
