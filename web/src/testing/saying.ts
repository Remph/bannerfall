import { messageParts } from '../components/messageParts';

const bare = (text: string | null) => (text ?? '').replace(/\s+/g, '');

/** For `getByText`: finds a `Message` by its whole text, which stands in a title and a sentence of their own. */
export function saying(message: string): (content: string, element: Element | null) => boolean {
  const { title, text } = messageParts(message);
  const whole = bare(title + text);
  return (_content, element) =>
    element !== null &&
    bare(element.textContent) === whole &&
    ![...element.children].some((child) => bare(child.textContent) === whole);
}
