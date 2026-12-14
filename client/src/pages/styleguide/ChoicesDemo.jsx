import { useState } from 'react';
import Checkbox from '../../ui/Checkbox.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import Section from '../../ui/Section.jsx';
import Switch from '../../ui/Switch.jsx';
import Demo from './Demo.jsx';

export const SKILLS = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'ai_ml', label: 'AI / ML' },
  { value: 'data', label: 'Data' },
  { value: 'design', label: 'Design' },
  { value: 'hardware', label: 'Hardware' },
  { value: 'devops', label: 'DevOps' },
  { value: 'gamedev', label: 'Game dev' },
  { value: 'security', label: 'Security' },
  { value: 'business', label: 'Business' },
];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((size) => ({ value: size, label: size }));

export default function ChoicesDemo({ number }) {
  return (
    <Section eyebrow={number} title="Choices">
      <Demo label="Checkbox">
        <Checkbox label="Unchecked" />
        <Checkbox label="Checked, with a hint" hint="Shown under the label" defaultChecked />
        <Checkbox label="Disabled" disabled />
        <Checkbox label="Disabled, checked" disabled defaultChecked />
        <div className="sg-focus-inside"><Checkbox label="Focus" /></div>
      </Demo>
      <Demo label="Checkbox, error">
        <Field label="Rules" error="Accept the rules to sign up" group>
          <Checkbox label="I accept the event rules" />
        </Field>
      </Demo>
      <Demo label="Switch">
        <Switch label="Looking for a team" defaultChecked />
        <Switch label="Theme revealed" hint="Shows the theme on the home page" />
        <Switch label="Disabled" disabled />
      </Demo>
      <RadioDemos />
      <ChipDemos />
    </Section>
  );
}

function RadioDemos() {
  const [size, setSize] = useState('M');
  const [missingSize, setMissingSize] = useState('');
  return (
    <Demo label="RadioGroup" column>
      <Field label="T-shirt size" required group>
        <RadioGroup name="sg-size" options={SIZES} value={size} onChange={setSize} />
      </Field>
      <Field label="T-shirt size (error)" error="Pick a size" required group>
        <RadioGroup name="sg-size-error" options={SIZES} value={missingSize} onChange={setMissingSize} />
      </Field>
      <Field label="T-shirt size (disabled, focus on the first)" group className="sg-focus-inside">
        <RadioGroup name="sg-size-off" options={SIZES} value="L" onChange={() => {}} disabled />
      </Field>
    </Demo>
  );
}

function ChipDemos() {
  const [skills, setSkills] = useState(['frontend', 'design']);
  const [noSkills, setNoSkills] = useState([]);
  return (
    <Demo label="ChipSelect" column>
      <Field label="Skills" hint="Pick at least one" required group>
        <ChipSelect name="sg-skills" options={SKILLS} value={skills} onChange={setSkills} />
      </Field>
      <Field label="Skills (error, focus on the first)" error="Pick at least one skill" group className="sg-focus-inside">
        <ChipSelect name="sg-skills-error" options={SKILLS.slice(0, 5)} value={noSkills} onChange={setNoSkills} />
      </Field>
      <Field label="Skills (disabled)" group>
        <ChipSelect name="sg-skills-off" options={SKILLS.slice(0, 5)} value={['backend']} onChange={() => {}} disabled />
      </Field>
    </Demo>
  );
}
