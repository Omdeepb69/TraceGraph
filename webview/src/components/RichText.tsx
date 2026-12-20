import React from 'react';

/** Renders text whose backticked parts are code. */
export const RichText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split('`').map((part, index) =>
      index % 2 === 1 ? <code key={index}>{part}</code> : <React.Fragment key={index}>{part}</React.Fragment>
    )}
  </>
);
