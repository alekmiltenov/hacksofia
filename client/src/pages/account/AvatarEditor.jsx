import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import Field from '../../ui/Field.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { decodeDoodle, DOODLE_CELLS, encodeDoodle } from '../../utils/doodle.js';
import { silhouetteDoodle } from '../../utils/figure.js';
import AvatarPreview from './AvatarPreview.jsx';
import DrawingBoard from './DrawingBoard.jsx';
import './AvatarEditor.css';

const SIZES = ['1', '2', '3']; // dot sizes and brush sizes, as radio values

// Draw your avatar as dots on the team page's figure. `draft` (useAvatarDraft) lives in the account page.
// No avatar yet shows the plain figure, the same look the team page uses.
export default function AvatarEditor({ user, draft }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const hintId = useId();
  const [pen, setPen] = useState({ tool: 'draw', dotSize: '2', brush: '1' });
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  const cells = useMemo(() => decodeDoodle(draft.avatar) ?? silhouetteDoodle(), [draft.avatar]);
  const dotCount = cells.filter(Boolean).length;
  const isSaving = draft.status === 'saving';

  async function save() {
    if (!draft.isDirty || isSaving) return;
    // Undo can lead back to "no avatar": saving that removes the saved one, so it asks first, like Remove
    if (draft.avatar === null) setIsConfirmingRemove(true);
    else if (await draft.save(draft.avatar)) showToast(t('account.avatar.saved'), { tone: 'success' });
  }

  async function remove() {
    const isRemoved = await draft.save(null);
    setIsConfirmingRemove(false);
    if (isRemoved) showToast(t('account.avatar.removed'), { tone: 'success' });
  }

  // Ctrl/⌘ + Z undo, + Shift + Z or Y redo, + S save, while focus is in the editor
  function handleShortcut(event) {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = shortcutKey(event);
    if (key === 'z' && !event.shiftKey) draft.undo();
    else if (key === 'y' || (key === 'z' && event.shiftKey)) draft.redo();
    else if (key === 's') save();
    else return;
    event.preventDefault();
  }

  return (
    <div className="avatar-editor" onKeyDown={handleShortcut}>
      <p className="avatar-editor__intro">{t('account.avatar.intro')}</p>
      {draft.isRestored && (
        <Alert title={t('account.avatar.restored.title')} onDismiss={draft.dismissRestored} dismissLabel={t('account.avatar.restored.dismiss')}>
          {t('account.avatar.restored.text')}
        </Alert>
      )}
      {draft.status === 'error' && (
        <Alert tone="error" title={errorMessage(draft.error.code)}>
          {draft.error.fields?.avatar && t('account.avatar.fieldError', { message: errorMessage(draft.error.fields.avatar) })}
        </Alert>
      )}

      <div className="avatar-editor__layout">
        <div className="avatar-editor__board">
          <DrawingBoard
            cells={cells}
            value={pen.tool === 'erase' ? 0 : Number(pen.dotSize)}
            brush={Number(pen.brush)}
            onDraw={(drawn) => draft.change(encodeDoodle(drawn))}
            role="img"
            tabIndex={0}
            // With no avatar the board shows the plain figure, whose dots aren't a drawing
            aria-label={draft.avatar === null ? t('account.avatar.boardEmpty') : t('account.avatar.board', { count: dotCount })}
            aria-describedby={hintId}
          />
          <p id={hintId} className="avatar-editor__hint">{t('account.avatar.hint')}</p>
        </div>

        <div className="avatar-editor__side">
          <PenSettings pen={pen} onChange={setPen} />
          <EditButtons draft={draft} />
          <AvatarPreview cells={cells} user={user} />

          <p className="avatar-editor__status" role="status">{statusText(t, draft)}</p>
          <div className="avatar-editor__buttons">
            {/* aria-disabled, not disabled: the button keeps the focus after saving, so the shortcuts still work */}
            <Button shadow onClick={save} loading={isSaving} aria-disabled={!draft.isDirty || isSaving || undefined}>
              {t('account.avatar.save')}
            </Button>
            {draft.isDirty && (
              <Button variant="ghost" onClick={draft.discard} disabled={isSaving}>{t('account.avatar.discard')}</Button>
            )}
            {draft.saved !== null && (
              <Button variant="ghost" onClick={() => setIsConfirmingRemove(true)} disabled={isSaving}>{t('account.avatar.remove')}</Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={isConfirmingRemove}
        title={t('account.avatar.removeConfirm.title')}
        confirmLabel={t('account.avatar.removeConfirm.confirm')}
        onConfirm={remove}
        onCancel={() => setIsConfirmingRemove(false)}
        loading={isSaving}
      >
        {t('account.avatar.removeConfirm.text')}
      </ConfirmDialog>
    </div>
  );
}

function PenSettings({ pen, onChange }) {
  const { t } = useTranslation();
  const sizeOptions = (kind) => SIZES.map((size) => ({ value: size, label: t(`account.avatar.${kind}.${size}`) }));
  const set = (key) => (value) => onChange({ ...pen, [key]: value });
  return (
    <>
      <Field label={t('account.avatar.tool.label')} group>
        <RadioGroup
          name="avatar-tool"
          options={[{ value: 'draw', label: t('account.avatar.tool.draw') }, { value: 'erase', label: t('account.avatar.tool.erase') }]}
          value={pen.tool}
          onChange={set('tool')}
        />
      </Field>
      <Field label={t('account.avatar.dotSize.label')} group>
        <RadioGroup name="avatar-dot-size" options={sizeOptions('dotSize')} value={pen.dotSize} onChange={set('dotSize')} disabled={pen.tool === 'erase'} />
      </Field>
      <Field label={t('account.avatar.brush.label')} group>
        <RadioGroup name="avatar-brush" options={sizeOptions('brush')} value={pen.brush} onChange={set('brush')} />
      </Field>
    </>
  );
}

function EditButtons({ draft }) {
  const { t } = useTranslation();
  return (
    <div className="avatar-editor__buttons" role="group" aria-label={t('account.avatar.editLabel')}>
      <Button variant="outline" size="s" onClick={draft.undo} disabled={!draft.canUndo}>{t('account.avatar.undo')}</Button>
      <Button variant="outline" size="s" onClick={draft.redo} disabled={!draft.canRedo}>{t('account.avatar.redo')}</Button>
      <Button variant="outline" size="s" onClick={() => draft.change(encodeDoodle(new Uint8Array(DOODLE_CELLS)))}>
        {t('account.avatar.clear')}
      </Button>
      <Button variant="outline" size="s" onClick={() => draft.change(encodeDoodle(silhouetteDoodle()))}>
        {t('account.avatar.silhouette')}
      </Button>
    </div>
  );
}

// The letter of a shortcut. On a Cyrillic (or other non-Latin) layout `key` is not a Latin letter, so the key's
// place on the keyboard (`code`, like KeyZ) decides.
function shortcutKey(event) {
  if (/^[a-z]$/i.test(event.key)) return event.key.toLowerCase();
  return event.code?.startsWith('Key') ? event.code.slice(3).toLowerCase() : '';
}

function statusText(t, draft) {
  if (draft.status === 'saving') return t('account.avatar.status.saving');
  if (draft.isDirty) return t('account.avatar.status.unsaved');
  return t(draft.saved === null ? 'account.avatar.status.none' : 'account.avatar.status.saved');
}
