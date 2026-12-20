import React from 'react';

const PATHS = {
  start: 'M4 3v10M13 3 6 8l7 5z',
  back: 'M11 3 5 8l6 5z',
  play: 'M5 2.5 13 8l-8 5.5z',
  pause: 'M4.5 3h2.5v10H4.5zM9 3h2.5v10H9z',
  forward: 'M5 3l6 5-6 5z',
  end: 'M12 3v10M3 3l7 5-7 5z',
} as const;

export const Icon: React.FC<{ name: keyof typeof PATHS }> = ({ name }) => (
  <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
