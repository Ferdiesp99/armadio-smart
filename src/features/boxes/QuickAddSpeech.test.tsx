import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../db/schema';
import { resetToSampleData } from '../../db/seed';
import { renderApp } from '../../test/render';

class FakeRecognition {
  static last: FakeRecognition | null = null;
  lang = '';
  interimResults = true;
  maxAlternatives = 5;
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.started = true;
  }
  abort() {
    this.onend?.();
  }
  say(text: string) {
    this.onresult?.({ results: [[{ transcript: text }]] });
    this.onend?.();
  }
}

const w = window as unknown as { webkitSpeechRecognition?: unknown };

beforeEach(async () => {
  await resetToSampleData(db);
});
afterEach(() => {
  delete w.webkitSpeechRecognition;
  FakeRecognition.last = null;
});

describe('voice dictation', () => {
  it('is hidden when the Web Speech API is missing', async () => {
    renderApp('/box/RI4Z');
    await screen.findByLabelText('Aggiungi un capo');
    expect(screen.queryByRole('button', { name: 'Detta un capo' })).not.toBeInTheDocument();
  });

  it('adds a dictated item in Italian', async () => {
    w.webkitSpeechRecognition = FakeRecognition;
    const user = userEvent.setup();
    renderApp('/box/RI4Z');
    await user.click(await screen.findByRole('button', { name: 'Detta un capo' }));
    const rec = FakeRecognition.last!;
    expect(rec).toMatchObject({ lang: 'it-IT', started: true, interimResults: false });
    expect(screen.getByText(/In ascolto/)).toBeInTheDocument();
    act(() => rec.say('tre calzini'));
    expect(await screen.findByText('Aggiunti 3 × Calze')).toBeInTheDocument();
    await waitFor(async () =>
      expect(await db.garments.where('location.boxId').equals('RI4Z').count()).toBe(3),
    );
  });

  it('explains a denied microphone', async () => {
    w.webkitSpeechRecognition = FakeRecognition;
    const user = userEvent.setup();
    renderApp('/box/RI4Z');
    await user.click(await screen.findByRole('button', { name: 'Detta un capo' }));
    act(() => {
      FakeRecognition.last!.onerror?.({ error: 'not-allowed' });
      FakeRecognition.last!.onend?.();
    });
    expect(await screen.findByText('Microfono non autorizzato.')).toBeInTheDocument();
  });
});
