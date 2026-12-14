import Badge from '../../ui/Badge.jsx';
import Card from '../../ui/Card.jsx';
import Divider from '../../ui/Divider.jsx';
import Section from '../../ui/Section.jsx';
import TagList from '../../ui/TagList.jsx';
import Demo from './Demo.jsx';

const TONES = ['accent', 'light', 'outline', 'success', 'warning', 'danger'];
const CARDS = [
  { label: 'Card', props: {}, text: 'The default: a step off the page, with a quiet line.' },
  { label: 'Card shadow', props: { shadow: true }, text: 'White edge and the accent offset shadow, like the sign-up sheet.' },
  { label: 'Card dots', props: { dots: true }, text: 'The halftone texture, for a little depth.' },
  { label: 'Card shadow dots', props: { shadow: true, dots: true }, text: 'Both, for the one thing on the page that matters most.' },
];

export default function SurfacesDemo({ number }) {
  return (
    <Section eyebrow={number} title="Surfaces">
      <div className="sg-grid">
        {CARDS.map((card) => (
          <Card key={card.label} {...card.props}>
            <p className="sg-demo__label">{card.label}</p>
            <p className="sg-note">{card.text}</p>
          </Card>
        ))}
      </div>
      <Demo label="Badge">
        {TONES.map((tone) => <Badge key={tone} tone={tone}>{tone}</Badge>)}
      </Demo>
      <Demo label="Badge stamp">
        <Badge stamp>Wanted · 2</Badge>
        <Badge tone="light" stamp>Full</Badge>
        <Badge tone="warning">Pending</Badge>
        <Badge tone="success">Accepted</Badge>
        <Badge tone="danger">Declined</Badge>
      </Demo>
      <Demo label="TagList">
        <TagList label="Stack" items={['React', 'Go', 'Postgres', 'Figma', 'Arduino']} />
      </Demo>
      <Demo label="Divider" column>
        <Divider />
        <Divider dashed />
      </Demo>
    </Section>
  );
}
