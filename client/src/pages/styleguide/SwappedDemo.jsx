import { useState } from 'react';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import Section from '../../ui/Section.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { SKILLS } from './ChoicesDemo.jsx';

// In the mixed black & white themes, .mix-alt sections swap page and ink; in the pure ones, .always-dark parts
// follow the page (see global.css). The kit only uses theme variables, so it follows the swap. In the other themes
// both areas look like the rest of the page.
export default function SwappedDemo({ number }) {
  const [skills, setSkills] = useState(['backend']);
  return (
    <Section eyebrow={number} title="In a swapped area">
      <div className="mix-alt sg-swapped">
        <p className="sg-note">
          A <code>.mix-alt</code> area: pick “Black with white” or “White with black” to see page and ink trade places.
        </p>
        <div className="sg-demo__items">
          <Button>Accent</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost →</Button>
          <Badge>Wanted · 2</Badge>
          <Badge tone="danger">Declined</Badge>
        </div>
        <div className="sg-grid">
          <Field label="Team name" error="This name is taken" required>
            <TextInput defaultValue="Null Pointers" />
          </Field>
          <Field label="Skills" group>
            <ChipSelect name="sg-swapped-skills" options={SKILLS.slice(0, 4)} value={skills} onChange={setSkills} />
          </Field>
        </div>
        <Alert tone="warning" title="Your team has one member">Invite someone, or the organizers will match you.</Alert>
        <Card shadow>
          <p className="sg-note">A Card brings its own surface, so it reads the same here.</p>
        </Card>
      </div>
      <div className="always-dark sg-dark">
        <p className="sg-note">
          An <code>.always-dark</code> part, like the manifesto sheet: dark in every theme, and the page colour in “Pure
          black” and “Pure white”.
        </p>
        <div className="sg-demo__items">
          <Button>Accent</Button>
          <Button variant="ghost">Ghost →</Button>
          <Badge tone="success">Accepted</Badge>
        </div>
        <Alert tone="error" title="Couldn’t save">Check your connection and try again.</Alert>
      </div>
    </Section>
  );
}
