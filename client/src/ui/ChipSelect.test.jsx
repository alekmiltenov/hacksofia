import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import ChipSelect from './ChipSelect.jsx';
import Field from './Field.jsx';

const SKILLS = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'design', label: 'Design' },
];

function SkillsForm({ onSubmit, initial = ['backend'], required = false }) {
  const [skills, setSkills] = useState(initial);
  return (
    <form aria-label="Profile" onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.target).getAll('skills')); }}>
      <Field label="Skills" group required={required}>
        <ChipSelect name="skills" options={SKILLS} value={skills} onChange={setSkills} />
      </Field>
      <button type="submit">Save</button>
    </form>
  );
}

describe('ChipSelect', () => {
  it('is a group of checkboxes named by the Field', () => {
    render(<SkillsForm onSubmit={() => {}} />);
    expect(screen.getByRole('group', { name: 'Skills' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Backend' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Frontend' })).not.toBeChecked();
  });

  it('toggles chips on and off by click and by Space', async () => {
    const user = userEvent.setup();
    render(<SkillsForm onSubmit={() => {}} />);
    await user.click(screen.getByText('Frontend'));
    expect(screen.getByRole('checkbox', { name: 'Frontend' })).toBeChecked();
    await user.click(screen.getByText('Backend'));
    expect(screen.getByRole('checkbox', { name: 'Backend' })).not.toBeChecked();

    screen.getByRole('checkbox', { name: 'Design' }).focus();
    await user.keyboard(' ');
    expect(screen.getByRole('checkbox', { name: 'Design' })).toBeChecked();
  });

  it('submits every chosen value with a native form', async () => {
    const user = userEvent.setup();
    let submitted;
    render(<SkillsForm onSubmit={(skills) => { submitted = skills; }} />);
    await user.click(screen.getByText('Design'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).toEqual(['backend', 'design']);
  });

  it('when required, fails native validation until a chip is chosen, and says it is required', async () => {
    const user = userEvent.setup();
    let submitted;
    render(<SkillsForm required initial={[]} onSubmit={(skills) => { submitted = skills; }} />);
    expect(screen.getByRole('group', { name: 'Skills (required)' })).toBeInTheDocument();
    const form = screen.getByRole('form', { name: 'Profile' });
    expect(form.checkValidity()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).toBeUndefined();

    await user.click(screen.getByText('Design'));
    expect(form.checkValidity()).toBe(true);
    await user.click(screen.getByText('Design'));
    expect(form.checkValidity()).toBe(false);
  });
});
