import { Message, type MessageProps } from './Message';
import { messageParts } from './messageParts';

interface NoteProps extends Omit<MessageProps, 'title' | 'text' | 'children'> {
  /** The whole message: its first sentence is the title, what follows the text under it. */
  children: string;
  /** A way on: a link or a button. */
  more?: MessageProps['children'];
}

/** A `Message` from one text of the dictionary. */
export function Note({ children: message, more, ...rest }: NoteProps) {
  const { title, text } = messageParts(message);
  return (
    <Message {...rest} title={title} text={text}>
      {more}
    </Message>
  );
}
