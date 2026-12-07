import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Help } from './Help.tsx';

function renderHelp(): HTMLElement {
  render(<Help label="About the times">Scheduled is the timetable's time.</Help>);
  return screen.getByRole('button', { name: 'About the times' });
}

describe('Help', () => {
  it('keeps the note hidden until it is asked for', () => {
    renderHelp();

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows the note while the pointer is on the button', () => {
    const button = renderHelp();

    fireEvent.mouseEnter(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent("Scheduled is the timetable's time.");

    fireEvent.mouseLeave(button);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows the note on keyboard focus and hides it on Escape', () => {
    const button = renderHelp();

    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.keyDown(button, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('hides the note when the focus moves on', () => {
    const button = renderHelp();

    fireEvent.focus(button);
    fireEvent.blur(button);

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows the note on a tap', () => {
    const button = renderHelp();

    fireEvent.click(button);

    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('gives the note to a screen reader as the description of the button', () => {
    const button = renderHelp();

    expect(button).toHaveAccessibleDescription("Scheduled is the timetable's time.");
  });
});
