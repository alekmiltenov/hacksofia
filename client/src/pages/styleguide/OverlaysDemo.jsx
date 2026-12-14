import { useState } from 'react';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import Dialog from '../../ui/Dialog.jsx';
import Field from '../../ui/Field.jsx';
import Section from '../../ui/Section.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import Demo from './Demo.jsx';

export default function OverlaysDemo({ number }) {
  return (
    <Section eyebrow={number} title="Overlays">
      <Demo label="Dialog">
        <RenameTeam />
        <LongDialog />
      </Demo>
      <Demo label="ConfirmDialog">
        <DeleteTeam />
      </Demo>
    </Section>
  );
}

function RenameTeam() {
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const save = () => {
    setIsOpen(false);
    showToast('Team renamed', { tone: 'success' });
  };
  const actions = (
    <>
      <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
      <Button onClick={save}>Save</Button>
    </>
  );
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Rename team</Button>
      <Dialog open={isOpen} onClose={() => setIsOpen(false)} title="Rename team" actions={actions}>
        <Field label="Team name" hint="3–40 characters, not used by another team" required>
          <TextInput defaultValue="Null Pointers" maxLength={40} />
        </Field>
      </Dialog>
    </>
  );
}

function LongDialog() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setIsOpen(true)}>Long text, size l</Button>
      <Dialog open={isOpen} onClose={() => setIsOpen(false)} title="Event rules" size="l" actions={<Button onClick={() => setIsOpen(false)}>Got it</Button>}>
        {Array.from({ length: 12 }, (_, i) => (
          <p key={i}>Paragraph {i + 1}. A long body scrolls inside the dialog while the title and the buttons stay put.</p>
        ))}
      </Dialog>
    </>
  );
}

function DeleteTeam() {
  const showToast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  function deleteTeam() {
    setIsDeleting(true);
    setTimeout(() => {
      setIsDeleting(false);
      setIsOpen(false);
      showToast('Team deleted', { tone: 'success' });
    }, 900);
  }

  return (
    <>
      <Button variant="danger" onClick={() => setIsOpen(true)}>Delete team</Button>
      <ConfirmDialog
        open={isOpen}
        title="Delete Null Pointers?"
        confirmLabel="Delete team"
        loading={isDeleting}
        onConfirm={deleteTeam}
        onCancel={() => setIsOpen(false)}
      >
        The team, its project and its pending requests are deleted, and every member becomes teamless. This can’t be undone.
      </ConfirmDialog>
    </>
  );
}
