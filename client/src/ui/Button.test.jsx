import { readFileSync } from 'node:fs';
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

  it.each([
    ['disabled `to`', { to: '/teams', disabled: true }],
    ['disabled `href`', { href: '/teams', disabled: true }],
    ['loading `to`', { to: '/teams', loading: true }],
    ['loading `href`', { href: '/teams', loading: true }],
  ])('a %s link can’t be followed, clicked or reached by keyboard', async (_, props) => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<MemoryRouter><Button onClick={onClick} {...props}>All teams</Button></MemoryRouter>);
    const link = screen.getByRole('link', { name: 'All teams' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).not.toHaveAttribute('href');
    await user.click(link);
    await user.tab();
    expect(link).not.toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('a loading link says it is busy', () => {
    render(<Button href="/teams" loading>All teams</Button>);
    expect(screen.getByRole('link', { name: 'All teams' })).toHaveAttribute('aria-busy', 'true');
  });

  it('a loading button ignores Enter too', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Save</Button>);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Button variant chip', () => {
  it('passes aria-pressed on, so a filter says whether it is on', () => {
    render(<><Button variant="chip" aria-pressed>All</Button><Button variant="chip" aria-pressed={false}>Wanted</Button></>);
    expect(screen.getByRole('button', { name: 'All', pressed: true })).toHaveClass('ui-button--chip');
    expect(screen.getByRole('button', { name: 'Wanted', pressed: false })).toHaveClass('ui-button--chip');
  });

  // Vitest doesn't apply imported stylesheets, so add the one under test.
  it('fills when on: with the accent on dark areas, with the ink on light ones', () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = readFileSync('src/ui/Button.css', 'utf8');
    render(
      <div style={{ '--accent': 'rgb(1, 2, 3)', '--black': 'rgb(4, 5, 6)' }}>
        <Button variant="chip" aria-pressed>Dark</Button>
        <div className="ink-block"><Button variant="chip" aria-pressed>Light</Button></div>
      </div>,
    );

    // --black is the page itself on dark areas, so filling with it there would look the same as off
    expect(getComputedStyle(screen.getByRole('button', { name: 'Dark' })).backgroundColor).toBe('rgb(1, 2, 3)');
    expect(getComputedStyle(screen.getByRole('button', { name: 'Light' })).backgroundColor).toBe('rgb(4, 5, 6)');
    style.remove();
  });
});

describe('Button shadow', () => {
  // jsdom never matches :hover and can't resolve var() in box-shadow, so stand in for both.
  it.each(['accent', 'dark', 'light', 'danger', 'outline'])('grows when a shadowed %s button is hovered', (variant) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = readFileSync('src/ui/Button.css', 'utf8')
      .replaceAll(':hover', '[data-hover]')
      .replaceAll('var(--button-shadow)', 'red')
      .replaceAll('var(--shadow-s)', '4px 4px 0')
      .replaceAll('var(--shadow-m)', '5px 5px 0');
    render(
      <>
        <Button variant={variant} shadow data-hover>Shadow</Button>
        <Button variant={variant} data-hover>Plain</Button>
        <Button variant={variant} shadow>Resting</Button>
      </>,
    );
    const shadowOf = (name) => getComputedStyle(screen.getByRole('button', { name })).boxShadow;

    expect(shadowOf('Shadow')).toBe('rgb(255, 0, 0) 7px 7px');
    expect(shadowOf('Plain')).toBe('rgb(255, 0, 0) 4px 4px');
    expect(shadowOf('Resting')).toBe('rgb(255, 0, 0) 5px 5px');
    style.remove();
  });
});

describe('Button press', () => {
  // jsdom never matches :hover or :active, so attributes stand in for both; the pointer stays over a pressed button.
  it.each(['accent', 'dark', 'light', 'danger', 'outline', 'chip'])('presses a hovered %s button flat, with or without a shadow', (variant) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = readFileSync('src/ui/Button.css', 'utf8')
      .replaceAll(':hover', '[data-hover]')
      .replaceAll(':active', '[data-active]')
      .replaceAll('var(--button-shadow)', 'red')
      .replaceAll('var(--shadow-s)', '4px 4px 0')
      .replaceAll('var(--shadow-m)', '5px 5px 0');
    render(
      <>
        <Button variant={variant} shadow data-hover data-active>Shadowed</Button>
        <Button variant={variant} data-hover data-active>Plain</Button>
      </>,
    );

    for (const name of ['Shadowed', 'Plain']) {
      const pressed = getComputedStyle(screen.getByRole('button', { name }));
      expect(pressed.boxShadow).toBe('none');
      expect(pressed.transform).toBe('translate(2px, 2px)');
    }
    style.remove();
  });
});

describe('IconButton', () => {
  it('is named by its label', () => {
    render(<IconButton label="Close">×</IconButton>);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('title', 'Close');
  });
});
