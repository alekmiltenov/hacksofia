import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import PageHeader from './PageHeader.jsx';

it('titles the page with an <h1>', () => {
  const { container } = render(<PageHeader title="Teams" />);

  expect(screen.getByRole('heading', { level: 1, name: 'Teams' })).toBeInTheDocument();
  expect(container.firstChild).not.toHaveClass('ui-page-header--section');
});

it('titles a section of a longer page with titleAs="h2"', () => {
  const { container } = render(<PageHeader titleAs="h2" title="Sponsors" actions={<a href="/">Become one</a>} />);

  expect(screen.getByRole('heading', { level: 2, name: 'Sponsors' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  expect(container.firstChild).toHaveClass('ui-page-header', 'ui-page-header--section');
});
