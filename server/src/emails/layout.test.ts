import { expect, it } from 'vitest';
import { authOrigin } from '../lib/auth-origin.js';
import { getInvitationAnsweredEmail } from './invitation-answered.js';
import { getSignInEmail } from './sign-in.js';

it('escapes names that people typed in the HTML and keeps them in the text', () => {
  const { html, text } = getInvitationAnsweredEmail(
    '<img src=x onerror=alert(1)>',
    { id: 'team-id', name: '</p><a href="https://evil.example">&amp;' },
    true,
    'en',
  );
  expect(html).not.toContain('<img src=x');
  expect(html).not.toContain('evil.example">');
  // Once in the hidden preview line, once in the card.
  expect(
    html.split(
      '&lt;img src=x onerror=alert(1)&gt; accepted the invitation and is now on the team “&lt;/p&gt;&lt;a href=&quot;https://evil.example&quot;&gt;&amp;amp;”.',
    ),
  ).toHaveLength(3);
  expect(text).toContain('“</p><a href="https://evil.example">&amp;”');
});

it('puts the logo, the button and the address to copy in the sign-in email', () => {
  const link = `${authOrigin}/sign-in/confirm?token=abc`;
  const { html } = getSignInEmail(link, 'bg');

  expect(html).toContain('<html lang="bg">');
  expect(html).toContain(`<img src="${authOrigin}/email-logo.png"`);
  expect(html.split(`href="${link}"`)).toHaveLength(3);
  expect(html).toContain(`>${link}</a>`);
});

it('leaves the address to copy out of the other emails', () => {
  const { html } = getInvitationAnsweredEmail(
    'Invitee',
    { id: 'team-id', name: 'Alpha' },
    false,
    'en',
  );
  expect(html.split(`href="${authOrigin}/teams/team-id"`)).toHaveLength(2);
  expect(html).not.toContain(`>${authOrigin}/teams/team-id</a>`);
});
