/** `text` with the first `words` found in it in <em>; the text alone when they are not in it (the café can change both in the admin). */
export function Emphasis({ text, words }: { text: string; words: string }) {
  const at = words ? text.indexOf(words) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <em>{words}</em>
      {text.slice(at + words.length)}
    </>
  );
}
