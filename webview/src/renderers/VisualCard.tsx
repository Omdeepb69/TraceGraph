import React from 'react';

interface VisualCardProps {
  className: string;
  name: string;
  type: string;
  children: React.ReactNode;
}

export const VisualCard: React.FC<VisualCardProps> = ({ className, name, type, children }) => (
  <section className={className} data-var-name={name}>
    <div className="card-header">
      <h3 className="var-name">{name}</h3>
      <span className="var-type">{type}</span>
    </div>
    {children}
  </section>
);

export const EmptyNotice: React.FC<{ what: string }> = ({ what }) => (
  <div className="empty-notice">&lt;empty {what}&gt;</div>
);
