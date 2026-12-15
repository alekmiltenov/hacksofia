import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { grantAdmin, listUsers, revokeAdmin } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useFocusAfterRemoval } from '../../hooks/useFocusAfterRemoval.js';
import { errorMessage, personName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Table from '../../ui/Table.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The master admin's page: who is an admin, granting and revoking. The backend answers 403 to everyone else.
export default function AdminAdminsPage() {
  const { t } = useTranslation();
  const showToast = useToast();
  const { data, error, reload } = useApi(listUsers, []);
  const [query, setQuery] = useState('');
  const [granting, setGranting] = useState(null);
  const [isGrantBusy, setIsGrantBusy] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [isRevokeBusy, setIsRevokeBusy] = useState(false);
  const adminsRef = useRef(null);
  const candidatesRef = useRef(null);
  const markRevoking = useFocusAfterRemoval(adminsRef, 'tbody tr');
  const markGranting = useFocusAfterRemoval(candidatesRef, 'tbody tr');

  async function confirmGrant() {
    setIsGrantBusy(true);
    try {
      await grantAdmin(granting.id);
      showToast(t('admin.admins.granted', { name: personName(granting) }), { tone: 'success' });
      setGranting(null);
      reload();
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
      // Another admin deleted the account: the question can only fail again
      if (caught.code === 'not_found') {
        setGranting(null);
        reload();
      }
    } finally {
      setIsGrantBusy(false);
    }
  }

  async function confirmRevoke() {
    setIsRevokeBusy(true);
    try {
      await revokeAdmin(revoking.id);
      showToast(t('admin.admins.revoked', { name: personName(revoking) }), { tone: 'success' });
      setRevoking(null);
      reload();
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
      // Another admin deleted the account: the question can only fail again
      if (caught.code === 'not_found') {
        setRevoking(null);
        reload();
      }
    } finally {
      setIsRevokeBusy(false);
    }
  }

  const needle = query.trim().toLocaleLowerCase();
  const people = data ?? [];
  const admins = people.filter((person) => person.role !== 'participant');
  const candidates = people.filter(
    (person) => person.role === 'participant' && `${person.name ?? ''} ${person.email}`.toLocaleLowerCase().includes(needle),
  );
  const personColumns = [
    { key: 'name', label: t('admin.admins.name'), sortable: true, render: personName },
    { key: 'email', label: t('admin.admins.email'), sortable: true },
  ];
  const adminColumns = [
    ...personColumns,
    {
      key: 'access',
      label: t('admin.admins.access'),
      align: 'end',
      render: (admin) =>
        admin.role === 'master_admin' ? (
          <Badge>{t('admin.admins.master')}</Badge>
        ) : (
          <Button size="s" variant="danger" onClick={(event) => { markRevoking(event.currentTarget); setRevoking(admin); }}>{t('admin.admins.revoke')}</Button>
        ),
    },
  ];
  const candidateColumns = [
    ...personColumns,
    {
      key: 'grant',
      label: t('admin.admins.access'),
      align: 'end',
      render: (person) => (
        <Button size="s" variant="outline" onClick={(event) => { markGranting(event.currentTarget); setGranting(person); }}>
          {t('admin.admins.grant')}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.admins.title')} description={t('admin.admins.description')} />
      {error ? (
        <ErrorState title={t('admin.admins.loadFailed')} onRetry={reload}>
          {errorMessage(error.code)}
        </ErrorState>
      ) : (
        <>
          <Table
            ref={adminsRef}
            tabIndex={-1}
            caption={t('admin.admins.caption')}
            columns={adminColumns}
            rows={admins}
            loading={!data}
          />
          <Section title={t('admin.admins.grantTitle')} className="admin__grant">
            <Field label={t('admin.admins.search')} hint={t('admin.admins.searchHint')} className="admin__search">
              <TextInput type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </Field>
            {needle && data && (
              <Table
                ref={candidatesRef}
                tabIndex={-1}
                caption={t('admin.admins.searchCaption')}
                columns={candidateColumns}
                rows={candidates}
                empty={<EmptyState title={t('admin.admins.noMatches')} />}
              />
            )}
          </Section>
        </>
      )}
      <ConfirmDialog
        open={revoking !== null}
        title={t('admin.admins.revokeTitle')}
        confirmLabel={t('admin.admins.revoke')}
        loading={isRevokeBusy}
        onConfirm={confirmRevoke}
        onCancel={() => setRevoking(null)}
      >
        <p>{revoking && t('admin.admins.revokeText', { name: personName(revoking) })}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={granting !== null}
        title={t('admin.admins.grantQuestion')}
        confirmLabel={t('admin.admins.grant')}
        loading={isGrantBusy}
        onConfirm={confirmGrant}
        onCancel={() => setGranting(null)}
      >
        <p>{granting && t('admin.admins.grantText', { name: personName(granting), email: granting.email })}</p>
      </ConfirmDialog>
    </>
  );
}
