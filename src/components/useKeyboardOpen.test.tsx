import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useKeyboardOpen } from './useKeyboardOpen';

class FakeViewport extends EventTarget {
  height = 800;
}

function Probe() {
  const open = useKeyboardOpen();
  return (
    <>
      <input aria-label="campo" />
      <button>bottone</button>
      <p>{open ? 'aperta' : 'chiusa'}</p>
    </>
  );
}

afterEach(() => {
  Reflect.deleteProperty(window, 'visualViewport');
});

describe('useKeyboardOpen', () => {
  it('is true only while a text field is focused and the viewport has shrunk', () => {
    const vv = new FakeViewport();
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    render(<Probe />);
    act(() => screen.getByLabelText('campo').focus());
    expect(screen.getByText('chiusa')).toBeInTheDocument();
    act(() => {
      vv.height = 450;
      vv.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByText('aperta')).toBeInTheDocument();
    act(() => screen.getByRole('button').focus());
    expect(screen.getByText('chiusa')).toBeInTheDocument();
  });

  it('stays false without the visualViewport API', () => {
    render(<Probe />);
    act(() => screen.getByLabelText('campo').focus());
    expect(screen.getByText('chiusa')).toBeInTheDocument();
  });
});
