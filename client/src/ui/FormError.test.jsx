import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import ChipSelect from './ChipSelect.jsx';
import Field from './Field.jsx';
import FormError from './FormError.jsx';
import TextInput from './TextInput.jsx';

const SKILLS = [{ value: 'design', label: 'Design' }];

describe('FormError', () => {
  it('is announced at once and links each problem to its field, groups included', async () => {
    const user = userEvent.setup();
    render(
      <form>
        <FormError
          title="Fix 2 fields to save"
          errors={[
            { fieldId: 'name', message: 'Enter your name' },
            { fieldId: 'skills', message: 'Pick at least one skill' },
          ]}
        />
        <Field label="Name" id="name" error="Enter your name"><TextInput /></Field>
        <Field label="Skills" id="skills" error="Pick at least one skill" group>
          <ChipSelect name="skills" options={SKILLS} value={[]} onChange={() => {}} />
        </Field>
      </form>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Fix 2 fields to save');

    await user.click(screen.getByRole('link', { name: 'Enter your name' }));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    await user.click(screen.getByRole('link', { name: 'Pick at least one skill' }));
    expect(screen.getByRole('checkbox', { name: 'Design' })).toHaveFocus();
  });

  it('shows a problem without a field as plain text', () => {
    render(<FormError title="Couldn’t save" errors={[{ message: 'The server is down' }]} />);
    expect(screen.getByRole('alert')).toHaveTextContent('The server is down');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
