import { useState } from 'react';
import { flushSync } from 'react-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Button from './Button.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Dialog from './Dialog.jsx';
import Field from './Field.jsx';
import TextInput from './TextInput.jsx';

function EditTeam({ extraActions = null, children = null }) {
  const [open, setOpen] = useState(false);
  const actions = (
    <>
      <Button onClick={() => setOpen(false)}>Save</Button>
      {extraActions}
    </>
  );
  return (
    <>
      <Button onClick={() => setOpen(true)}>Rename team</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Rename team" actions={actions}>
        <Field label="Team name"><TextInput /></Field>
        {children}
      </Dialog>
    </>
  );
}

function renderOnPage(ui) {
  // like the app: the page in its own root next to the dialog's portal
  const root = document.body.appendChild(document.createElement('div'));
  return render(ui, { container: root });
}

// Like a menu link that asks a question before it leaves the page: the question opens first, then the menu closes
function MenuWithDialog() {
  const [isMenuOpen, setMenuOpen] = useState(true);
  const [isAsking, setAsking] = useState(false);
  return (
    <header>
      <Button onClick={() => setMenuOpen(!isMenuOpen)}>Menu</Button>
      {isMenuOpen && <nav><Button onClick={() => { flushSync(() => setAsking(true)); setMenuOpen(false); }}>Mentors</Button></nav>}
      <Dialog open={isAsking} onClose={() => setAsking(false)} title="Leave this page?" />
    </header>
  );
}

describe('Dialog', () => {
  it('gives focus to the nearest control before the opener when the opener is gone on close', async () => {
    const user = userEvent.setup();
    render(<MenuWithDialog />);
    await user.click(screen.getByRole('button', { name: 'Mentors' }));
    expect(screen.queryByRole('button', { name: 'Mentors' })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: 'Menu' })).toHaveFocus();
  });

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
    const close = screen.getByRole('button', { name: 'Dismiss' });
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

  it('skips hidden and disabled controls when wrapping', async () => {
    const user = userEvent.setup();
    const extra = (
      <>
        <Button disabled>Archive</Button>
        <Button hidden>Delete</Button>
        <span style={{ display: 'none' }}><Button>Transfer</Button></span>
      </>
    );
    render(<EditTeam extraActions={extra} />);
    await user.click(screen.getByRole('button', { name: 'Rename team' }));
    await user.tab();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('keeps focus on the dialog itself when it has nothing to focus', async () => {
    const user = userEvent.setup();
    render(<Dialog open onClose={() => {}} title="Rules" role="alertdialog">Read them.</Dialog>);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveFocus();
    await user.tab();
    expect(dialog).toHaveFocus();
  });

  it('makes the rest of the page inert while open, and gives it back on close', async () => {
    const user = userEvent.setup();
    const { container } = renderOnPage(<EditTeam />);
    await user.click(screen.getByRole('button', { name: 'Rename team' }));
    expect(container).toHaveAttribute('inert');
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull();
    await user.keyboard('{Escape}');
    expect(container).not.toHaveAttribute('inert');
  });

  it('nested: the inner dialog makes the outer inert, and closing it gives the outer back', async () => {
    const user = userEvent.setup();
    function Inner() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Rules</Button>
          <Dialog open={open} onClose={() => setOpen(false)} title="Rules">Read them.</Dialog>
        </>
      );
    }
    const { container } = renderOnPage(<EditTeam><Inner /></EditTeam>);
    await user.click(screen.getByRole('button', { name: 'Rename team' }));
    const outer = screen.getByRole('dialog', { name: 'Rename team' }).parentElement;
    await user.click(screen.getByRole('button', { name: 'Rules' }));
    expect(outer).toHaveAttribute('inert');
    expect(container).toHaveAttribute('inert');

    await user.keyboard('{Escape}');
    expect(outer).not.toHaveAttribute('inert');
    expect(container).toHaveAttribute('inert'); // still under the outer dialog
    expect(screen.getByRole('button', { name: 'Rules' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(container).not.toHaveAttribute('inert');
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
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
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
    expect(screen.getByRole('button', { name: 'CANCEL' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('ignores Cancel and Esc while its action runs', async () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open loading title="Delete team?" confirmLabel="Delete" onConfirm={() => {}} onCancel={onCancel}>
        Gone for good.
      </ConfirmDialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    await userEvent.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('takes other words than CANCEL, for a question like leave without saving', () => {
    render(
      <ConfirmDialog open title="Leave?" confirmLabel="Leave" cancelLabel="STAY" onConfirm={() => {}} onCancel={() => {}}>
        Unsaved.
      </ConfirmDialog>,
    );
    expect(screen.getByRole('button', { name: 'STAY' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'CANCEL' })).not.toBeInTheDocument();
  });

  it('starts on Cancel even when its text has a link', () => {
    render(
      <ConfirmDialog open title="Leave team?" confirmLabel="Leave" onConfirm={() => {}} onCancel={() => {}}>
        You lose access. <a href="/rules">Read the rules</a>
      </ConfirmDialog>,
    );
    expect(screen.getByRole('button', { name: 'CANCEL' })).toHaveFocus();
  });
});
