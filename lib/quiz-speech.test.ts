import { describe, expect, it } from "vitest";

import { optionDisplayText, optionLetter, optionSpeechText, questionDisplayText } from "./quiz-speech";

describe("questionDisplayText", () => {
  it("drops a number the admin typed in front", () => {
    expect(questionDisplayText("1. ¿Cuál es la realidad?")).toBe("¿Cuál es la realidad?");
    expect(questionDisplayText("12) ¿Por qué?")).toBe("¿Por qué?");
  });

  it("keeps numbers that are part of the question", () => {
    expect(questionDisplayText("50 horas para hacer una silla. ¿Por qué?")).toBe("50 horas para hacer una silla. ¿Por qué?");
    expect(questionDisplayText("1.5 millones de personas")).toBe("1.5 millones de personas");
  });

  it("never returns an empty prompt", () => {
    expect(questionDisplayText("3. ")).toBe("3.");
  });
});

describe("optionDisplayText", () => {
  it("drops a typed letter label", () => {
    expect(optionDisplayText("A) Es la forma más segura")).toBe("Es la forma más segura");
    expect(optionDisplayText("b. Es como un cubo de hielo")).toBe("Es como un cubo de hielo");
    expect(optionDisplayText("C: Ninguna")).toBe("Ninguna");
  });

  it("keeps text that only starts with a letter", () => {
    expect(optionDisplayText("A veces sí")).toBe("A veces sí");
    expect(optionDisplayText("Y luego")).toBe("Y luego");
  });
});

describe("optionLetter", () => {
  it("letters options by position like spreadsheet columns", () => {
    expect([0, 1, 2, 25, 26, 27].map(optionLetter)).toEqual(["A", "B", "C", "Z", "AA", "AB"]);
  });
});

describe("optionSpeechText", () => {
  it("announces the letter from the position, not the one typed", () => {
    expect(optionSpeechText("A) Es como guardar un cubo de hielo", 1)).toBe("Opción B. Es como guardar un cubo de hielo");
  });
});
