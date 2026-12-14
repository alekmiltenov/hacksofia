import { useState } from 'react';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Section from '../../ui/Section.jsx';
import Skeleton from '../../ui/Skeleton.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';
import Demo from './Demo.jsx';

const TOASTS = [
  { tone: 'info', message: 'Mentor selection isn’t open yet.' },
  { tone: 'success', message: 'Join request sent.' },
  { tone: 'warning', message: 'Your team has one member.' },
  { tone: 'error', message: 'Couldn’t send the invitation. Try again.' },
];

export default function FeedbackDemo({ number }) {
  const showToast = useToast();

  return (
    <Section eyebrow={number} title="Feedback">
      <Demo label="Alert" column>
        <Alert tone="info">Mentor selection isn’t open yet. You can already look through the mentors.</Alert>
        <Alert tone="success">Join request sent. The leader gets an email.</Alert>
        <Alert tone="warning" title="Your team has one member">Teams need 2–5 people. Invite someone or ask the organizers to match you.</Alert>
        <DismissibleAlert />
      </Demo>
      <Demo label="Toast">
        {TOASTS.map(({ tone, message }) => (
          <Button key={tone} variant="outline" size="s" onClick={() => showToast(message, { tone })}>{tone}</Button>
        ))}
      </Demo>
      <Demo label="Spinner">
        <Spinner size="s" />
        <Spinner />
        <Spinner size="l" />
      </Demo>
      <Demo label="Skeleton" column>
        <Skeleton width="45%" height="28px" />
        <Skeleton />
        <Skeleton width="80%" />
      </Demo>
      <Demo label="EmptyState" column>
        <EmptyState title="No join requests" action={<Button variant="outline" size="s">Copy invite link</Button>}>
          When someone asks to join your team, they show up here.
        </EmptyState>
      </Demo>
      <Demo label="ErrorState" column>
        <ErrorState title="Couldn’t load teams" onRetry={() => showToast('Trying again…')}>
          The server didn’t answer. Your changes are safe.
        </ErrorState>
      </Demo>
    </Section>
  );
}

function DismissibleAlert() {
  const [isShown, setIsShown] = useState(true);
  if (!isShown) return <Button variant="ghost" onClick={() => setIsShown(true)}>Show the dismissed alert again</Button>;
  return (
    <Alert tone="error" title="Couldn’t save your profile" onDismiss={() => setIsShown(false)}>
      <p>Check your connection and try again.</p>
    </Alert>
  );
}
