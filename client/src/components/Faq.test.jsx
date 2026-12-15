import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import Faq from './Faq.jsx';

it('starts with every question closed, then opens the one that is pressed', async () => {
  render(<EventContentProvider><Faq /></EventContentProvider>);
  expect(screen.queryByRole('button', { expanded: true })).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'WHO CAN JOIN?' }));

  expect(screen.getByRole('button', { expanded: true })).toHaveTextContent('WHO CAN JOIN?');
});
