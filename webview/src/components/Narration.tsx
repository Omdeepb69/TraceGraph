import React from 'react';
import { Question } from '../state/quiz';
import { FrameState } from '../types';
import { RichText } from './RichText';

interface NarrationProps {
  frame: FrameState;
  question: Question | null;
  given: string | undefined;
  onAnswer: (option: string) => void;
}

/** What this step does, or a question about it while a prediction is pending. */
export const Narration: React.FC<NarrationProps> = ({ frame, question, given, onAnswer }) => {
  const insight = frame.insight;
  if (!insight) return null;

  if (question && given === undefined) {
    return (
      <section className="narration is-question" aria-live="polite">
        <p className="narration-text">
          <RichText text={question.prompt} />
        </p>
        <div className="quiz-options">
          {question.options.map((option, index) => (
            <button key={option} type="button" className="button" onClick={() => onAnswer(option)}>
              <kbd>{index + 1}</kbd> {option}
            </button>
          ))}
        </div>
      </section>
    );
  }

  const outcome =
    insight.kind === 'condition' && typeof insight.outcome === 'boolean'
      ? String(insight.outcome)
      : insight.kind === 'assign'
        ? insight.result
        : null;
  const showWorking = insight.substituted != null && insight.substituted !== outcome;

  return (
    <section className={`narration kind-${insight.kind}`} aria-live="polite">
      {question && (
        <p className={given === question.answer ? 'verdict is-right' : 'verdict is-wrong'}>
          {given === question.answer ? 'Right.' : `Not quite: you said ${given}, it is ${question.answer}.`}
        </p>
      )}
      <p className="narration-text">
        <RichText text={insight.text} />
      </p>
      {insight.hint && (
        <p className="narration-hint">
          <RichText text={insight.hint} />
        </p>
      )}
      <p className="working">
        <span className="line-number">
          {frame.event_type === 'line' || insight.source ? `Line ${frame.line_number}` : '\u00a0'}
        </span>
        {!showWorking && insight.source && <code>{insight.source}</code>}
        {showWorking && (
          <>
            <code>{insight.substituted}</code>
            {outcome != null && (
              <>
                <span aria-hidden="true">→</span>
                <code className={`outcome is-${outcome}`}>{outcome}</code>
              </>
            )}
          </>
        )}
      </p>
    </section>
  );
};
