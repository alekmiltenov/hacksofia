import { useState } from 'react';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Switch from '../../ui/Switch.jsx';
import Table from '../../ui/Table.jsx';
import Tabs from '../../ui/Tabs.jsx';
import Demo from './Demo.jsx';

const PEOPLE = [
  { id: 1, name: 'Ana Petrova', grade: '11', team: 'Null Pointers', status: 'leader' },
  { id: 2, name: 'Boris Georgiev', grade: 'uni2', team: '', status: 'teamless' },
  { id: 3, name: 'Elena Dimitrova', grade: '9', team: 'Async Owls', status: 'member' },
  { id: 4, name: 'Ivan Kolev', grade: '12', team: 'Null Pointers', status: 'member' },
];
const STATUS_TONES = { leader: 'accent', member: 'outline', teamless: 'warning' };
const COLUMNS = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'grade', label: 'Grade', sortable: true },
  { key: 'team', label: 'Team', sortable: true, render: (person) => person.team || '—' },
  { key: 'status', label: 'Status', render: (person) => <Badge tone={STATUS_TONES[person.status]}>{person.status}</Badge> },
  { key: 'actions', label: 'Actions', align: 'end', render: () => <Button variant="outline" size="s">Edit</Button> },
];

export default function StructureDemo({ number }) {
  return (
    <Section eyebrow={number} title="Structure">
      <Demo label="PageHeader" column>
        <Card>
          <PageHeader
            eyebrow={<><b>3</b> MEMBERS · 2 OPEN</>}
            title="Null Pointers"
            description="We build a bot that books the last free table in the hall."
            actions={<Button variant="outline">Edit team</Button>}
          />
        </Card>
      </Demo>
      <Demo label="PageHeader heading a section" column>
        <PageHeader titleAs="h2" title="Sponsors" actions={<Button variant="ghost" size="s">Become a sponsor →</Button>} />
      </Demo>
      <Demo label="Section" column>
        <Section title="Join requests" eyebrow={<><b>2</b> PENDING</>} actions={<Button size="s" variant="outline">Copy invite link</Button>}>
          <p className="sg-note">Section content.</p>
        </Section>
      </Demo>
      <Demo label="Tabs and Table" column>
        <AdminTabs />
      </Demo>
    </Section>
  );
}

function AdminTabs() {
  const [tab, setTab] = useState('people');
  const [isLoading, setIsLoading] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const table = (
    <Table
      caption="Participants"
      columns={COLUMNS}
      rows={isEmpty ? [] : PEOPLE}
      loading={isLoading}
      empty={<EmptyState title="No participants yet">People show up here after their first sign-in.</EmptyState>}
    />
  );
  const tabs = [
    { id: 'people', label: 'People', content: table },
    { id: 'teams', label: 'Teams', content: <p className="sg-note">Teams would be listed here.</p> },
    { id: 'mentors', label: 'Mentors', content: <p className="sg-note">Mentors and their free spots.</p> },
    { id: 'results', label: 'Results', content: <p className="sg-note">Awards for the leaderboard.</p> },
    { id: 'log', label: 'Admin log', content: <p className="sg-note">Every admin change, newest first.</p> },
  ];

  return (
    <>
      <div className="sg-switches">
        <Switch label="Loading" checked={isLoading} onChange={(e) => setIsLoading(e.target.checked)} />
        <Switch label="Empty" checked={isEmpty} onChange={(e) => setIsEmpty(e.target.checked)} />
      </div>
      <Tabs label="Admin" tabs={tabs} value={tab} onChange={setTab} />
    </>
  );
}
