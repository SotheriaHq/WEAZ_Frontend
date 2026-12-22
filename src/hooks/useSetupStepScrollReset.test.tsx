import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSetupStepScrollReset } from './useSetupStepScrollReset';

function Fixture({ nested = true }: { nested?: boolean }) {
  const [step, setStep] = useState('Social');
  const { wizardRootRef, queueStepScrollReset } = useSetupStepScrollReset(step);
  return (
    <div data-testid="outer" style={{ overflowY: nested ? 'auto' : 'visible' }}>
      <div data-testid="inner" style={{ overflowY: nested ? 'auto' : 'visible' }}>
        <div ref={wizardRootRef}>
          <h1>{step}</h1>
          <button type="button" onClick={() => setStep('Draft')}>Restore draft</button>
          <button type="button" onClick={() => {
            queueStepScrollReset();
            setStep('Policies');
          }}>Continue</button>
        </div>
      </div>
    </div>
  );
}

function Reentry({ reset }: { reset: boolean }) {
  const { wizardRootRef } = useSetupStepScrollReset('essentials', reset);
  return <div ref={wizardRootRef}>Essentials</div>;
}

describe('Store Setup scroll ownership', () => {
  it('resets the shared scroll owner on deliberate cross-route Back entry', () => {
    const { rerender } = render(
      <div data-testid="shared" style={{ overflowY: 'auto' }}><span>Social</span></div>,
    );
    const scroller = screen.getByTestId('shared');
    scroller.scrollTop = 170;
    rerender(<div data-testid="shared" style={{ overflowY: 'auto' }}><Reentry reset /></div>);
    expect(scroller.scrollTop).toBe(0);
  });

  it('preserves restored position and resets only the wizard’s closest scroll owner after Continue', () => {
    render(<Fixture />);
    const outer = screen.getByTestId('outer');
    const inner = screen.getByTestId('inner');
    outer.scrollTop = 80;
    inner.scrollTop = 120;

    fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
    expect(inner.scrollTop).toBe(120);
    expect(outer.scrollTop).toBe(80);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('heading', { name: 'Policies' })).toBeInTheDocument();
    expect(inner.scrollTop).toBe(0);
    expect(outer.scrollTop).toBe(80);
  });

  it('uses the document scroll owner when the wizard has no nested scroller', () => {
    const original = Object.getOwnPropertyDescriptor(document, 'scrollingElement');
    const viewport = document.documentElement;
    const previousTop = viewport.scrollTop;
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: viewport });
    try {
      render(<Fixture nested={false} />);
      viewport.scrollTop = 98;
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      expect(viewport.scrollTop).toBe(0);
    } finally {
      viewport.scrollTop = previousTop;
      if (original) Object.defineProperty(document, 'scrollingElement', original);
      else Reflect.deleteProperty(document, 'scrollingElement');
    }
  });
});
