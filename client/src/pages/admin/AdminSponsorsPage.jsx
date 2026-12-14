import { useTranslation } from 'react-i18next';
import { sponsorsApi } from '../../api/adminApi.js';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import { ImageUrlField, TextField, VisibleField, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';
import NameCell from './NameCell.jsx';

const TIERS = ['alpha', 'beta', 'gamma', 'partner']; // highest first, the order the API lists them in
const OPTIONAL = ['logoUrl', 'websiteUrl'];
const MAX_NAME_LENGTH = 100; // server/API.md, admin sponsors

export default function AdminSponsorsPage() {
  const { t } = useTranslation();
  const texts = {
    title: t('admin.sponsors.title'),
    description: t('admin.sponsors.description'),
    caption: t('admin.sponsors.caption'),
    add: t('admin.sponsors.add'),
    addTitle: t('admin.sponsors.addTitle'),
    editTitle: t('admin.sponsors.editTitle'),
    deleteTitle: t('admin.sponsors.deleteTitle'),
    deleteText: (sponsor) => t('admin.sponsors.deleteText', { name: sponsor.name }),
    empty: t('admin.sponsors.empty'),
  };
  const columns = [
    {
      key: 'name',
      label: t('admin.content.name'),
      sortable: true,
      render: (sponsor) => <NameCell name={sponsor.name} imageUrl={sponsor.logoUrl} isVisible={sponsor.isVisible} />,
    },
    {
      key: 'tier',
      label: t('admin.sponsors.tier'),
      sortable: true,
      sortValue: (sponsor) => TIERS.indexOf(sponsor.tier),
      render: (sponsor) => t(`sponsors.tiers.${sponsor.tier}`),
    },
    {
      key: 'websiteUrl',
      label: t('admin.sponsors.website'),
      render: (sponsor) =>
        sponsor.websiteUrl ? (
          <a className="admin__link" href={sponsor.websiteUrl} target="_blank" rel="noreferrer">{sponsor.websiteUrl}</a>
        ) : (
          '—'
        ),
    },
  ];
  return (
    <AdminResource
      texts={texts}
      load={sponsorsApi.list}
      columns={columns}
      searchText={(sponsor) => `${sponsor.name} ${t(`sponsors.tiers.${sponsor.tier}`)}`}
      toForm={(sponsor) => ({
        ...textValues(sponsor, ['name', 'tier', ...OPTIONAL]),
        isVisible: sponsor?.isVisible ?? true,
      })}
      Fields={SponsorFields}
      save={saveSponsor}
      remove={sponsorsApi.remove}
    />
  );
}

function SponsorFields(form) {
  const { t } = useTranslation();
  const { values, errors, onChange } = form;
  return (
    <>
      <TextField {...form} name="name" label={t('admin.content.name')} maxLength={MAX_NAME_LENGTH} required />
      <Field label={t('admin.sponsors.tier')} required error={errors.tier}>
        <Select
          value={values.tier}
          placeholder={t('admin.sponsors.chooseTier')}
          options={TIERS.map((tier) => ({ value: tier, label: t(`sponsors.tiers.${tier}`) }))}
          onChange={(event) => onChange('tier', event.target.value)}
        />
      </Field>
      <ImageUrlField {...form} name="logoUrl" label={t('admin.sponsors.logoUrl')} />
      <TextField
        {...form}
        name="websiteUrl"
        label={t('admin.sponsors.websiteUrl')}
        hint={t('admin.content.urlHint')}
        inputMode="url"
        maxLength={500}
      />
      <VisibleField {...form} />
    </>
  );
}

function saveSponsor(values, sponsor) {
  return sponsorsApi.save(sponsor, {
    name: values.name,
    tier: values.tier,
    ...optionalValues(values, OPTIONAL),
    isVisible: values.isVisible,
  });
}
