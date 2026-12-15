import { useTranslation } from 'react-i18next';
import Checkbox from '../../ui/Checkbox.jsx';
import Field from '../../ui/Field.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import ImagePreview from './ImagePreview.jsx';

// Form pieces for AdminResource sections. `values`, `errors` and `onChange` are what AdminResource gives to Fields,
// and `name` is the API's field name, so the server's error for it shows under its input.

export function TextField({ name, label, required, hint, multiline, values, errors, onChange, ...props }) {
  const Control = multiline ? TextArea : TextInput;
  return (
    <Field label={label} required={required} hint={hint} error={errors[name]}>
      <Control value={values[name]} onChange={(event) => onChange(name, event.target.value)} {...props} />
    </Field>
  );
}

/** `<name>Bg` and `<name>En` side by side. Only the Bulgarian one can be required. */
export function BilingualFields({ name, label, required, ...props }) {
  const { t } = useTranslation();
  return (
    <div className="admin__bilingual">
      <TextField {...props} name={`${name}Bg`} label={t('admin.content.inBg', { label })} required={required} />
      <TextField {...props} name={`${name}En`} label={t('admin.content.inEn', { label })} />
    </div>
  );
}

export function ImageUrlField({ label, ...props }) {
  const { t } = useTranslation();
  const url = props.values[props.name].trim();
  return (
    <>
      <TextField {...props} label={label} inputMode="url" maxLength={500} hint={t('admin.content.urlHint')} />
      {url && <ImagePreview url={url} alt={t('admin.content.preview', { label })} />}
    </>
  );
}

export function VisibleField({ values, onChange }) {
  const { t } = useTranslation();
  return (
    <Checkbox
      label={t('admin.content.visible')}
      hint={t('admin.content.visibleHint')}
      checked={values.isVisible}
      onChange={(event) => onChange('isVisible', event.target.checked)}
    />
  );
}

/** A number field's text for the request body: empty is null, and text that is no number goes as typed, for the server to report. */
export function numberValue(text) {
  if (text.trim() === '') return null;
  return Number.isFinite(Number(text)) ? Number(text) : text;
}

/** The form's text values for an item, '' where it has none (and everywhere for a new one). */
export function textValues(item, names) {
  return Object.fromEntries(names.map((name) => [name, item?.[name] ?? '']));
}

/** Optional fields for the request body: an empty one means "not set", which the API takes as null. */
export function optionalValues(values, names) {
  return Object.fromEntries(names.map((name) => [name, values[name].trim() || null]));
}
