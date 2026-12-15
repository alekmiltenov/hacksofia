import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { grantAdmin, listAdmins, listUsers, revokeAdmin } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useSession } from '../../hooks/useSession.jsx';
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
  const { user } = useSession();
  const showToast = useToast();
  const [attempt, setAttempt] = useState(0);
  const { data, error } = useApi(loadPeople, [attempt]);
  const [query, setQuery] = useState('');
  const [grantingIds, setGrantingIds] = useState([]);
  const [revoking, setRevoking] = useState(null);
  const [isRevokeBusy, setIsRevokeBusy] = useState(false);

  async function grant(person) {
    setGrantingIds((ids) => [...ids, person.id]);
    try {
      await grantAdmin(person.id);
      showToast(t('admin.admins.granted', { name: personName(person) }), { tone: 'success' });
      setAttempt((count) => count + 1);
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
      if (caught.code === 'not_found') setAttempt((count) => count + 1); // another admin deleted the account
    } finally {
      setGrantingIds((ids) => ids.filter((id) => id !== person.id));
    }
  }

  async function confirmRevoke() {
    setIsRevokeBusy(true);
    try {
      await revokeAdmin(revoking.id);
      showToast(t('admin.admins.revoked', { name: personName(revoking) }), { tone: 'success' });
      setRevoking(null);
      setAttempt((count) => count + 1);
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
      // Another admin deleted the account: the question can only fail again
      if (caught.code === 'not_found') {
        setRevoking(null);
        setAttempt((count) => count + 1);
      }
    } finally {
      setIsRevokeBusy(false);
    }
  }

  const needle = query.trim().toLocaleLowerCase();
  const candidates = (data?.users ?? []).filter(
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
      // Only the master admin gets here, so the signed-in account is the protected one
      render: (admin) =>
        admin.id === user.id ? (
          <Badge>{t('admin.admins.master')}</Badge>
        ) : (
          <Button size="s" variant="danger" onClick={() => setRevoking(admin)}>{t('admin.admins.revoke')}</Button>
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
        <Button size="s" variant="outline" loading={grantingIds.includes(person.id)} onClick={() => grant(person)}>
          {t('admin.admins.grant')}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.admins.title')} description={t('admin.admins.description')} />
      {error ? (
        <ErrorState title={t('admin.admins.loadFailed')} retryLabel={t('common.retry')} onRetry={() => setAttempt(attempt + 1)}>
          {errorMessage(error.code)}
        </ErrorState>
      ) : (
        <>
          <Table
            caption={t('admin.admins.caption')}
            columns={adminColumns}
            rows={data?.admins ?? []}
            loading={!data}
            loadingLabel={t('admin.loading')}
          />
          <Section title={t('admin.admins.grantTitle')} className="admin__grant">
            <Field label={t('admin.admins.search')} hint={t('admin.admins.searchHint')} className="admin__search">
              <TextInput type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </Field>
            {needle && data && (
              <Table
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
        cancelLabel={t('admin.resource.cancel')}
        loading={isRevokeBusy}
        onConfirm={confirmRevoke}
        onCancel={() => !isRevokeBusy && setRevoking(null)}
      >
        <p>{revoking && t('admin.admins.revokeText', { name: personName(revoking) })}</p>
      </ConfirmDialog>
    </>
  );
}

async function loadPeople() {
  const [admins, users] = await Promise.all([listAdmins(), listUsers()]);
  return { admins, users };
}
