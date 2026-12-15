import Alert from './Alert.jsx';

export default function FormError({ title, errors = [], ...props }) {
  return (
    <Alert {...props} tone="error" title={title}>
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

// Focus the field ourselves: a plain #id link would change the page's address, and can't focus a fieldset.
function focusField(event, fieldId) {
  event.preventDefault();
  const target = document.getElementById(fieldId);
  // a group's id is on its fieldset, so focus the first choice in it
  const control = target?.matches('fieldset') ? target.querySelector('input, select, textarea') : target;
  control?.focus();
}
