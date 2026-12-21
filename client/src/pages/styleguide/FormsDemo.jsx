import Field from '../../ui/Field.jsx';
import Section from '../../ui/Section.jsx';
import Select from '../../ui/Select.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';

export const GRADES = [
  ...['8', '9', '10', '11', '12'].map((grade) => ({ value: grade, label: `Grade ${grade}` })),
  ...[1, 2, 3, 4, 5, 6].map((year) => ({ value: `uni${year}`, label: `University, year ${year}` })),
];

// Text controls in every state. Uncontrolled (defaultValue) here only to keep the page short.
export default function FormsDemo({ number }) {
  return (
    <Section eyebrow={number} title="Forms">
      <div className="sg-grid">
        <Field label="Name" hint="2-60 characters" required>
          <TextInput defaultValue="Ana Petrova" autoComplete="off" />
        </Field>
        <Field label="Email (focus)">
          <TextInput type="email" className="sg-focus" placeholder="you@school.bg" />
        </Field>
        <Field label="Phone" error="Enter a valid phone number, e.g. +359 88 123 4567" required>
          <TextInput type="tel" defaultValue="088" />
        </Field>
        <Field label="School (disabled)" hint="Only organizers can change this">
          <TextInput defaultValue="Example High School" disabled />
        </Field>
        <Field label="Grade" required>
          <Select options={GRADES} placeholder="Choose your grade" defaultValue="" />
        </Field>
        <Field label="Grade (error)" error="Choose your grade">
          <Select options={GRADES} placeholder="Choose your grade" defaultValue="" />
        </Field>
        <Field label="Grade (disabled)">
          <Select options={GRADES} defaultValue="11" disabled />
        </Field>
        <Field label="Bio" hint="Up to 300 characters, shown on your badge">
          <TextArea maxLength={300} placeholder="What do you like to build?" />
        </Field>
        <Field label="Project description" error="Keep it under 2,000 characters">
          <TextArea defaultValue="A bot that books the last free table in the hall." />
        </Field>
      </div>
    </Section>
  );
}
