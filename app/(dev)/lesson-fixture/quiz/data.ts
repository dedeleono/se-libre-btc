// Dev-only quiz fixture data, shared by the page and its stub submit route.

export const FIXTURE_AUDIO: Record<string, string> = {
  "¿Cuál es la realidad de ahorrar a largo plazo en dinero fíat (moneda del gobierno)?": "/lesson-fixture/quiz/audio/q1.mp3",
  "Opción A. Es la forma más segura de ahorrar porque el gobierno garantiza que los precios nunca subirán.": "/lesson-fixture/quiz/audio/o1.mp3",
  "Opción B. Es como guardar un cubo de hielo en la mano: pierde su valor silenciosamente con el tiempo.": "/lesson-fixture/quiz/audio/o2.mp3",
  "Opción C. Es la única manera de desarrollar una preferencia temporal baja y protegerte de la volatilidad.": "/lesson-fixture/quiz/audio/o3.mp3",
};

export const FIXTURE_QUIZ = {
  id: "fixture-quiz",
  title: "Quiz lección 1",
  description: null,
  allowRetries: true,
  showCorrectAnswers: true,
  passingScore: 70,
  questions: [
    {
      id: "q1",
      prompt: "1. ¿Cuál es la realidad de ahorrar a largo plazo en dinero fíat (moneda del gobierno)?",
      type: "MULTIPLE_CHOICE" as const,
      metadata: null,
      points: 1,
      options: [
        { id: "q1-a", content: "A) Es la forma más segura de ahorrar porque el gobierno garantiza que los precios nunca subirán.", isCorrect: false },
        { id: "q1-b", content: "B) Es como guardar un cubo de hielo en la mano: pierde su valor silenciosamente con el tiempo.", isCorrect: true },
        { id: "q1-c", content: "C) Es la única manera de desarrollar una preferencia temporal baja y protegerte de la volatilidad.", isCorrect: false },
      ],
    },
    {
      id: "q2",
      prompt: "2. Un campesino guarda sus mejores granos para sembrarlos en la próxima lluvia. ¿Qué demuestra esta acción?",
      type: "MULTIPLE_CHOICE" as const,
      metadata: null,
      points: 1,
      options: [
        { id: "q2-a", content: "A) Que no le gusta vender en el mercado.", isCorrect: false },
        { id: "q2-b", content: "B) Una preferencia temporal baja: renuncia a algo hoy para tener más mañana.", isCorrect: true },
        { id: "q2-c", content: "C) Que no sabe cuánto valen sus frijoles.", isCorrect: false },
      ],
    },
  ],
};
