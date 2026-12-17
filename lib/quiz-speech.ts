// What the quiz player shows and what the read-aloud audio says, derived from the stored quiz text.
//
// Admins type numbering into the text itself ("1. ¿Cuál…", "A) Es la forma…"), while the player
// already numbers questions and letters options by position. Showing both printed "1. 1." and let a
// typed letter disagree with the option's real position, so the typed prefix is removed and the
// letter always comes from the position: the badge on screen and the spoken "Opción A" match.

const QUESTION_NUMBER_PREFIX = /^\s*\d{1,3}\s*[.)]\s+/;
const OPTION_LETTER_PREFIX = /^\s*[A-Za-z]\s*[).:]\s+/;

export function questionDisplayText(prompt: string): string {
  const stripped = prompt.replace(QUESTION_NUMBER_PREFIX, "").trim();
  return stripped || prompt.trim();
}

export function optionDisplayText(content: string): string {
  const stripped = content.replace(OPTION_LETTER_PREFIX, "").trim();
  return stripped || content.trim();
}

/** "A", "B", … "Z", then "AA", "AB", … like spreadsheet columns. */
export function optionLetter(index: number): string {
  let n = index;
  let letter = "";
  do {
    letter = String.fromCharCode(65 + (n % 26)) + letter;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return letter;
}

// The course content is Spanish, so the spoken label is too, whatever language the interface is in.
const SPOKEN_OPTION_LABEL = "Opción";

export function questionSpeechText(prompt: string): string {
  return questionDisplayText(prompt);
}

export function optionSpeechText(content: string, index: number): string {
  return `${SPOKEN_OPTION_LABEL} ${optionLetter(index)}. ${optionDisplayText(content)}`;
}
