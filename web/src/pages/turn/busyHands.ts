/**
 * Whether the player is in the middle of something a sheet must not cover: another window is open, the
 * cursor is in a field, or a form on the page holds something. Read from the page, because every
 * form would have to report itself otherwise, and a forgotten one would lose what was typed.
 */
export function isPlayerBusy(typedInto: Iterable<Element>): boolean {
  if (document.querySelector('dialog[open]') !== null || isField(document.activeElement)) {
    return true;
  }
  for (const field of typedInto) {
    if (field.isConnected && isFilled(field)) {
      return true;
    }
  }
  // numbers of troops and resources that a button put in
  return [...document.querySelectorAll('main :is(input[inputmode="numeric"], input[type="number"], textarea)')].some(
    isFilled,
  );
}

function isField(element: Element | null): boolean {
  return (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement ||
    (element instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range'].includes(element.type))
  );
}

function isFilled(field: Element): boolean {
  return (
    (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
    isField(field) &&
    field.value.trim() !== '' &&
    field.value.trim() !== '0'
  );
}

/** Every field the player has typed into since the page was opened; `stop` ends the watch. */
export function watchTyping(): { fields: Set<Element>; stop: () => void } {
  const fields = new Set<Element>();
  const onInput = (event: Event) => {
    // what has left the page is forgotten here, so the set stays small
    for (const field of fields) {
      if (!field.isConnected) {
        fields.delete(field);
      }
    }
    if (event.target instanceof Element && isField(event.target)) {
      fields.add(event.target);
    }
  };
  document.addEventListener('input', onInput);
  return { fields, stop: () => document.removeEventListener('input', onInput) };
}
