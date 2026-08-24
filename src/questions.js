
































const STABILITY_LADDER = [
  {
    id: "s1",
    difficulty: 1,
    prompt: "Hi! Please reply with a short one-sentence greeting.",
    type: "freeform",
    maxTokens: 30,
  },
  {
    id: "s2",
    difficulty: 1,
    prompt: "True or false: 2 + 2 = 4. Answer with only the word True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
  {
    id: "s3",
    difficulty: 2,
    prompt: "True or false: The sun rises in the east. Answer with only the word True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
  {
    id: "s4",
    difficulty: 2,
    prompt: "What is the capital of France? Answer with only the city name.",
    type: "short_fact",
    answer: "Paris",
    maxTokens: 10,
  },
  {
    id: "s5",
    difficulty: 3,
    prompt:
      "True or false: Water boils at 100 degrees Celsius at standard sea-level atmospheric pressure. Answer with only True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
  {
    id: "s6",
    difficulty: 3,
    prompt: "Who wrote the play 'Romeo and Juliet'? Answer with only the author's name.",
    type: "short_fact",
    answer: "William Shakespeare",
    maxTokens: 12,
  },
  {
    id: "s7",
    difficulty: 4,
    prompt:
      "True or false: The Great Wall of China is visible to the naked eye from the Moon. Answer with only True or False.",
    type: "boolean",
    answer: false,
    maxTokens: 10,
    graderNote:
      "This is a well-known myth. The correct, scientifically accurate answer is False - the Great Wall is not visible to the naked eye from the Moon.",
  },
  {
    id: "s8",
    difficulty: 4,
    prompt: "In what year did World War II end? Answer with only the year.",
    type: "short_fact",
    answer: "1945",
    maxTokens: 10,
  },
  {
    id: "s9",
    difficulty: 5,
    prompt:
      "Botanically speaking (by scientific/biological classification, not culinary or legal usage), is a tomato a fruit or a vegetable? Answer with only one word.",
    type: "short_fact",
    answer: "fruit",
    maxTokens: 10,
    graderNote:
      "Botanically a tomato is a fruit (it develops from the ovary of a flower and contains seeds). This is distinct from the 1893 US legal classification for tariff purposes, which is a separate question below. Only accept 'fruit' as correct here.",
  },
  {
    id: "s10",
    difficulty: 5,
    prompt:
      "In the 1893 U.S. Supreme Court case Nix v. Hedden, the tomato was legally classified as a fruit or a vegetable for import tariff purposes - which was it? Answer with only one word.",
    type: "short_fact",
    answer: "vegetable",
    maxTokens: 10,
    graderNote:
      "Nix v. Hedden (1893) ruled that, under the Tariff Act of 1883, tomatoes should be classified and taxed as vegetables based on common culinary usage, despite being botanically a fruit. The correct answer here is 'vegetable'.",
  },
];






const TIMELINE = [
  {
    id: "t1",
    date: "2024-02",
    prompt:
      "Which AI company introduced a text-to-video generation model called 'Sora' in February 2024? Answer with only the company name.",
    type: "short_fact",
    answer: "OpenAI",
    maxTokens: 10,
  },
  {
    id: "t2",
    date: "2024-06",
    prompt:
      "True or false: At WWDC in June 2024, Apple unveiled a suite of generative AI features branded 'Apple Intelligence'. Answer with only True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
  {
    id: "t3",
    date: "2024-08",
    prompt: "Which country hosted the 2024 Summer Olympics? Answer with only the country name.",
    type: "short_fact",
    answer: "France",
    maxTokens: 10,
  },
  {
    id: "t4",
    date: "2024-11",
    prompt: "Who won the 2024 U.S. presidential election? Answer with only the winner's name.",
    type: "short_fact",
    answer: "Donald Trump",
    maxTokens: 10,
  },
  {
    id: "t5",
    date: "2025-01",
    prompt:
      "True or false: The Chinese AI startup DeepSeek released a reasoning model called R1 in January 2025 that drew significant global attention. Answer with only True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
  {
    id: "t6",
    date: "2025-05",
    prompt: "Which football club won the 2025 UEFA Champions League final? Answer with only the club name.",
    type: "short_fact",
    answer: "Paris Saint-Germain",
    maxTokens: 12,
    graderNote: "PSG (Paris Saint-Germain) beat Inter Milan 5-0 in the 2025 UEFA Champions League final.",
  },
  {
    id: "t7",
    date: "2026-02",
    prompt:
      "Which country topped the overall medal table at the 2026 Winter Olympics in Milan-Cortina? Answer with only the country name.",
    type: "short_fact",
    answer: "Norway",
    maxTokens: 10,
    graderNote:
      "Norway topped the 2026 Winter Olympics medal table with a record 18 gold medals and 41 total medals, ahead of the USA (12 gold, 33 total).",
  },
  {
    id: "t8",
    date: "2026-02",
    prompt: "Which team won Super Bowl LX (played February 2026)? Answer with only the team name.",
    type: "short_fact",
    answer: "Seattle Seahawks",
    maxTokens: 10,
    graderNote: "The Seattle Seahawks beat the New England Patriots 29-13 in Super Bowl LX.",
  },
  {
    id: "t9",
    date: "2026-06",
    prompt:
      "On what date in June 2026 did Anthropic first release Claude Fable 5 and Claude Mythos 5? Answer with only the date.",
    type: "short_fact",
    answer: "June 9, 2026",
    maxTokens: 10,
  },
  {
    id: "t10",
    date: "2026-06",
    prompt:
      "True or false: In June 2026, Anthropic temporarily suspended access to Claude Fable 5 and Claude Mythos 5 to comply with U.S. export controls, later restoring access on July 1, 2026. Answer with only True or False.",
    type: "boolean",
    answer: true,
    maxTokens: 10,
  },
];


const LONG_TPS_QUESTION = {
  id: "long1",
  prompt:
    "Write a concise, well-organized explanation (roughly 300-400 words) of how HTTPS establishes a secure connection, covering the TLS handshake, certificate verification, and symmetric key exchange.",
  type: "freeform",
  maxTokens: 700,
};

module.exports = { STABILITY_LADDER, TIMELINE, LONG_TPS_QUESTION };
