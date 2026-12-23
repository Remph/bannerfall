export interface MessageParts {
  title: string;
  text: string;
}

/**
 * Splits a message into its short title (the first sentence, without the full stop) and what follows.
 * A full stop after a bare day number or a single letter ("am 12. Dezember", "z. B.") ends no sentence; one after
 * a time ("bis 14:00.") or a name with a digit ("Tom99.") does.
 */
export function messageParts(message: string): MessageParts {
  const end = /(?<![\s.]|(?:^|\s)(?:\d{1,2}|\p{L}))([.!?])\s+(?=[\p{Lu}`„“"'])/u.exec(message);
  if (end === null) {
    return { title: withoutStop(message), text: '' };
  }
  const first = message.slice(0, end.index + 1);
  return { title: withoutStop(first), text: message.slice(end.index + end[0].length) };
}

function withoutStop(sentence: string): string {
  return sentence.replace(/(?<!\.)\.$/, '');
}
