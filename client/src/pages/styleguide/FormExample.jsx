import { useState } from 'react';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import FormError from '../../ui/FormError.jsx';
import Section from '../../ui/Section.jsx';
import Select from '../../ui/Select.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { SKILLS } from './ChoicesDemo.jsx';
import { GRADES } from './FormsDemo.jsx';

const EMPTY = { name: '', grade: '', skills: [] };
const FIELD_IDS = { name: 'sg-form-name', grade: 'sg-form-grade', skills: 'sg-form-skills' };

// How the pieces work together: validate on submit, FormError at the top linking to each field,
// the errors on the fields, the button loading while it "saves", a toast when it's done.
export default function FormExample({ number }) {
  const showToast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const errorList = Object.entries(errors).map(([field, message]) => ({ fieldId: FIELD_IDS[field], message }));

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      showToast(`Saved ${form.name.trim()}’s profile`, { tone: 'success', title: 'Profile saved' });
    }, 900);
  }

  return (
    <Section eyebrow={number} title="A whole form">
      <Card as="form" shadow noValidate onSubmit={submit} aria-label="Example profile" className="sg-form">
        {errorList.length > 0 && <FormError title={`Fix ${errorList.length} field(s) to save`} errors={errorList} />}
        <Field label="Name" id={FIELD_IDS.name} error={errors.name} required>
          <TextInput name="name" value={form.name} onChange={(e) => update('name', e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Grade" id={FIELD_IDS.grade} error={errors.grade} required>
          <Select name="grade" options={GRADES} placeholder="Choose your grade" value={form.grade} onChange={(e) => update('grade', e.target.value)} />
        </Field>
        <Field label="Skills" id={FIELD_IDS.skills} hint="Pick at least one" error={errors.skills} required group requiredLabel="required">
          <ChipSelect name="skills" options={SKILLS} value={form.skills} onChange={(skills) => update('skills', skills)} />
        </Field>
        <div className="sg-form__actions">
          <Button type="submit" loading={isSaving}>Save profile</Button>
          <Button variant="outline" onClick={() => { setForm(EMPTY); setErrors({}); }}>Clear</Button>
        </div>
      </Card>
    </Section>
  );
}

function validate(form) {
  const errors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 60) errors.name = 'Your name must be 2–60 characters';
  if (!form.grade) errors.grade = 'Choose your grade';
  if (form.skills.length === 0) errors.skills = 'Pick at least one skill';
  return errors;
}
