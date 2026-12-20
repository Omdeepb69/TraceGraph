import React from 'react';
import { ExampleProgram } from '../types';

interface WelcomeProps {
  examples: ExampleProgram[];
  onOpenExample: (id: string) => void;
}

export const Welcome: React.FC<WelcomeProps> = ({ examples, onOpenExample }) => (
  <div className="welcome">
    <h2>See what your code does</h2>
    <p>
      Open a Python file and select <strong>Run file</strong>, or start with an algorithm below. Your
      copy is yours to edit.
    </p>
    {examples.length > 0 && (
      <ul className="example-list">
        {examples.map(({ id, title, summary }) => (
          <li key={id}>
            <button type="button" onClick={() => onOpenExample(id)}>
              <strong>{title}</strong>
              <span>{summary}</span>
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);
