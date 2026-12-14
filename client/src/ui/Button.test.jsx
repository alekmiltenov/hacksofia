import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Button from './Button.jsx';
import IconButton from './IconButton.jsx';

describe('Button', () => {
  it('is a plain button by default that calls onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('can be disabled', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('while loading stays focusable, says it is busy and ignores clicks and form submits', async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading onClick={onClick}>Save</Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a form when type is submit', async () => {
    const onSubmit = vi.fn((e) => e.preventDefault());
    render(<form onSubmit={onSubmit}><Button type="submit">Send</Button></form>);
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('renders a router link with `to`', () => {
    render(<MemoryRouter><Button to="/teams">All teams</Button></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'All teams' })).toHaveAttribute('href', '/teams');
  });

  it('renders a plain link with `href`', () => {
    render(<Button href="mailto:team@example.com" variant="ghost">Email us</Button>);
    expect(screen.getByRole('link', { name: 'Email us' })).toHaveAttribute('href', 'mailto:team@example.com');
  });

  it('renders a disabled link without an href', () => {
    render(<MemoryRouter><Button to="/teams" disabled>All teams</Button></MemoryRouter>);
    const link = screen.getByRole('link', { name: 'All teams' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).not.toHaveAttribute('href');
  });
});

describe('IconButton', () => {
  it('is named by its label', () => {
    render(<IconButton label="Close">×</IconButton>);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('title', 'Close');
  });
});
