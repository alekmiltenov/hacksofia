import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { doodleMask, encodeDoodle } from '../utils/doodle.js';
import { HEAD_BOX, silhouetteDoodle } from '../utils/figure.js';
import Avatar from './Avatar.jsx';

const avatar = encodeDoodle(silhouetteDoodle());

it("shows the head of the person's doodle and keeps the name and initials for screen readers", () => {
  const { container } = render(<Avatar name="Georgi Dimitrov" avatar={avatar} highlight />);
  const round = container.firstChild;
  expect(round).toHaveAttribute('title', 'Georgi Dimitrov');
  expect(round).toHaveClass('avatar--doodle', 'avatar--highlight');
  expect(round.querySelector('.avatar__doodle').style.maskImage).toBe(doodleMask(avatar, HEAD_BOX));
  expect(round.querySelector('.visually-hidden')).toHaveTextContent('GD');
});

it('keeps the halftone initials without a doodle or with an invalid one', () => {
  for (const value of [null, 'v1.broken']) {
    const { container, unmount } = render(<Avatar name="Georgi Dimitrov" avatar={value} />);
    expect(container.firstChild).not.toHaveClass('avatar--doodle');
    expect(container.firstChild).toHaveTextContent('GD');
    expect(container.querySelector('.avatar__doodle')).toBeNull();
    unmount();
  }
});
