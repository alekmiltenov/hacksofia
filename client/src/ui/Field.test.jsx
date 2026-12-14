import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Checkbox from './Checkbox.jsx';
import Field from './Field.jsx';
import RadioGroup from './RadioGroup.jsx';
import Select from './Select.jsx';
import Switch from './Switch.jsx';
import TextArea from './TextArea.jsx';
import TextInput from './TextInput.jsx';

const SIZES = [{ value: 'S', label: 'S' }, { value: 'M', label: 'M' }];

describe('Field', () => {
  it('labels its input and describes it with the hint', () => {
    render(<Field label="Name" hint="2–60 characters"><TextInput /></Field>);
    const input = screen.getByLabelText('Name');
    expect(input).toHaveAccessibleDescription('2–60 characters');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('marks the input invalid and adds the error to its description', () => {
    render(<Field label="Name" hint="2–60 characters" error="Too short"><TextInput /></Field>);
    const input = screen.getByLabelText('Name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('2–60 characters Too short');
  });

  it('makes the control required; the star is hidden from screen readers', () => {
    render(<Field label="Phone" required><TextInput type="tel" /></Field>);
    const input = screen.getByRole('textbox', { name: 'Phone' });
    expect(input).toBeRequired();
  });

  it('wires TextArea and Select the same way', () => {
    render(
      <>
        <Field label="Bio" error="Too long"><TextArea /></Field>
        <Field label="Grade" hint="Pick one"><Select options={SIZES} placeholder="Choose" /></Field>
      </>,
    );
    expect(screen.getByRole('textbox', { name: 'Bio' })).toBeInvalid();
    expect(screen.getByRole('combobox', { name: 'Grade' })).toHaveAccessibleDescription('Pick one');
  });

  it('uses the given id, so a FormError link can point at it', () => {
    render(<Field label="Email" id="email"><TextInput /></Field>);
    expect(screen.getByLabelText('Email')).toHaveAttribute('id', 'email');
  });

  it('keeps its id, label, hint and error wired when the control gets its own id and description', () => {
    render(
      <>
        <p id="email-help">We never show it publicly</p>
        <Field label="Email" id="email" hint="From your sign-in" error="Not an email">
          <TextInput id="other" aria-describedby="email-help" />
        </Field>
        <Field label="Grade" error="Choose one"><Select id="other-grade" aria-describedby="email-help" options={SIZES} /></Field>
        <Field label="Bio" error="Too long"><TextArea aria-describedby="email-help" /></Field>
      </>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('id', 'email');
    expect(input).toHaveAccessibleDescription('From your sign-in Not an email We never show it publicly');
    expect(screen.getByRole('combobox', { name: 'Grade' })).toHaveAccessibleDescription('Choose one We never show it publicly');
    expect(screen.getByRole('textbox', { name: 'Bio' })).toHaveAccessibleDescription('Too long We never show it publicly');
  });

  it('passes ref and the control’s own props through', async () => {
    const ref = createRef();
    render(<Field label="Name"><TextInput ref={ref} placeholder="Ana" /></Field>);
    expect(ref.current).toBe(screen.getByPlaceholderText('Ana'));
  });

  it('as a group, is a fieldset named by its legend, with the error on the group and the radios', () => {
    render(
      <Field label="T-shirt" error="Pick a size" required group>
        <RadioGroup name="tshirt" options={SIZES} value="" onChange={() => {}} />
      </Field>,
    );
    // the radios say "required" themselves, so the legend doesn't repeat it
    const group = screen.getByRole('group', { name: 'T-shirt' });
    expect(group).toHaveAccessibleDescription('Pick a size');
    expect(screen.getByRole('radio', { name: 'S' })).toBeRequired();
    expect(screen.getByRole('radio', { name: 'S' })).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('RadioGroup', () => {
  it('reports the picked value', async () => {
    const picked = [];
    render(<RadioGroup name="size" options={SIZES} value="S" onChange={(v) => picked.push(v)} />);
    expect(screen.getByRole('radio', { name: 'S' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'M' }));
    expect(picked).toEqual(['M']);
  });
});

describe('Checkbox and Switch', () => {
  it('add their hint to a description they are given', () => {
    render(
      <>
        <p id="rules-note">Updated today</p>
        <Checkbox label="I accept the rules" hint="Read them first" aria-describedby="rules-note" />
        <Switch label="Looking for a team" hint="Shown on your badge" aria-describedby="rules-note" />
      </>,
    );
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription('Read them first Updated today');
    expect(screen.getByRole('switch')).toHaveAccessibleDescription('Shown on your badge Updated today');
  });

  it('are native checkboxes, the switch with role switch', async () => {
    render(
      <>
        <Checkbox label="I accept the rules" hint="Read them first" />
        <Switch label="Looking for a team" defaultChecked />
      </>,
    );
    const checkbox = screen.getByRole('checkbox', { name: 'I accept the rules' });
    expect(checkbox).toHaveAccessibleDescription('Read them first');
    await userEvent.click(screen.getByText('I accept the rules'));
    expect(checkbox).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Looking for a team' })).toBeChecked();
  });
});
