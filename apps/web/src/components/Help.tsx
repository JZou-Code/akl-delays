import { useId, useState, type ReactElement, type ReactNode } from 'react';

export interface HelpProps {
  // Names the button for a screen reader, such as "About these waits".
  label: string;
  children: ReactNode;
}

// A question mark that shows a note while the pointer or the keyboard focus is on it.
export function Help({ label, children }: HelpProps): ReactElement {
  const id = useId();
  const [open, setOpen] = useState(false);
  const show = (): void => setOpen(true);
  const hide = (): void => setOpen(false);
  return (
    <span className="help" onMouseEnter={show} onMouseLeave={hide}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        // A touch screen has no hover, so a tap opens the note as well.
        onClick={show}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(event) => {
          if (event.key === 'Escape') hide();
        }}
      >
        ?
      </button>
      <span role="tooltip" id={id} className="help-note" hidden={!open}>
        {children}
      </span>
    </span>
  );
}
