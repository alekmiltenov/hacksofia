import Button from '../../ui/Button.jsx';
import IconButton from '../../ui/IconButton.jsx';
import { CheckIcon, CloseIcon } from '../../ui/icons.jsx';
import Section from '../../ui/Section.jsx';
import Demo from './Demo.jsx';

const VARIANTS = ['accent', 'light', 'outline', 'ghost', 'danger'];

export default function ActionsDemo({ number }) {
  return (
    <Section eyebrow={number} title="Actions">
      <Demo label="Variants">
        {VARIANTS.map((variant) => <Button key={variant} variant={variant}>{variant}</Button>)}
        <Button variant="chip" aria-pressed="true">chip on</Button>
        <Button variant="chip" aria-pressed="false">chip off</Button>
      </Demo>
      <Demo label="On a light area">
        {/* .ink-block marks a light area, like the teams page: focus rings and ghost turn to its ink */}
        <div className="sg-light ink-block">
          <Button variant="dark">dark</Button>
          <Button variant="outline">outline</Button>
          <Button variant="ghost">ghost →</Button>
          <Button variant="chip" aria-pressed="true">chip on</Button>
          <Button variant="chip" aria-pressed="false">chip off</Button>
          <Button variant="outline" className="sg-focus">focus</Button>
        </div>
      </Demo>
      <Demo label="Sizes">
        <Button size="s">Small</Button>
        <Button>Medium</Button>
        <Button size="l">Large</Button>
      </Demo>
      <Demo label="States">
        <Button>Default</Button>
        <Button className="sg-focus">Focus</Button>
        <Button shadow>Shadow</Button>
        <Button variant="light" shadow>Light shadow</Button>
        <Button disabled>Disabled</Button>
        <Button loading>Saving</Button>
        <Button variant="outline" loading>Loading</Button>
      </Demo>
      <Demo label="Links">
        <Button to="/teams">All teams →</Button>
        <Button variant="outline" href="https://example.com">Outside link</Button>
        <Button variant="ghost" to="/teams">Ghost link →</Button>
        <Button to="/teams" disabled>Disabled link</Button>
      </Demo>
      <Demo label="IconButton">
        <IconButton label="Close"><CloseIcon /></IconButton>
        <IconButton label="Accept" variant="outline"><CheckIcon /></IconButton>
        <IconButton label="Accept" variant="accent"><CheckIcon /></IconButton>
        <IconButton label="Close" size="s" variant="outline"><CloseIcon /></IconButton>
        <IconButton label="Close" className="sg-focus"><CloseIcon /></IconButton>
        <IconButton label="Close" disabled><CloseIcon /></IconButton>
      </Demo>
    </Section>
  );
}
