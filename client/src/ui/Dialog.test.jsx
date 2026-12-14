import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Button from './Button.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Dialog from './Dialog.jsx';
import Field from './Field.jsx';
import TextInput from './TextInput.jsx';

function EditTeam() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Rename team</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Rename team" actions={<Button onClick={() => setOpen(false)}>Save</Button>}>
        <Field label="Team name"><TextInput /></Field>
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('is a labelled modal dialog that focuses its first field, not the close button', async () => {
    render(<EditTeam />);
    await userEvent.click(screen.getByRole('button', { name: 'Rename team' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename team' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('textbox', { name: 'Team name' })).toHaveFocus();
  });

  it('keeps Tab inside the dialog, both ways', async () => {
    const user = userEvent.setup();
    render(<EditTeam />);
    await user.click(screen.getByRole('button', { name: 'Rename team' }));
    const input = screen.getByRole('textbox', { name: 'Team name' });
    const close = screen.getByRole('button', { name: 'Close' });
    const save = screen.getByRole('button', { name: 'Save' });

    await user.tab();
    expect(save).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus(); // wrapped from the last control to the first
    await user.tab({ shift: true });
    expect(save).toHaveFocus(); // and from the first back to the last
    await user.tab({ shift: true });
    expect(input).toHaveFocus();
  });

  it('closes on Esc and gives focus back to the button that opened it', async () => {
    const user = userEvent.setup();
    render(<EditTeam />);
    const opener = screen.getByRole('button', { name: 'Rename team' });
    await user.click(opener);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('locks the page scroll while open and restores it after', async () => {
    const user = userEvent.setup();
    render(<EditTeam />);
    await user.click(screen.getByRole('button', { name: 'Rename team' }));
    expect(document.body.style.overflow).toBe('hidden');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.body.style.overflow).toBe('');
  });

  it('renders nothing while closed', () => {
    render(<Dialog open={false} onClose={() => {}} title="Hidden">Text</Dialog>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ConfirmDialog', () => {
  it('is an alertdialog described by its text, with focus on Cancel and no close button', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="Delete team?" confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel}>
        This can’t be undone.
      </ConfirmDialog>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Delete team?' });
    expect(dialog).toHaveAccessibleDescription('This can’t be undone.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
