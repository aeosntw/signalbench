# Signalbench | AI Proxy Benchmark

A local, self-hosted benchmark for OpenAI-compatible AI proxy APIs. It opens a web
console where you configure the target proxy and a fact-checking judge model,
then runs every model behind the proxy through a token-light test.

## Quick start

```bash
npm install
npm start
```

Then open **http://localhost:4173**.

1. Go to **Settings** and fill in:
   - **AI Proxy under test** - base URL (e.g. `http://localhost:8080/v1`) and
     API key of the proxy you want to benchmark. Ensure this works, or the benchmark won't!
   - **Fact-check judge model** - a model used only to grade answers. This should theoretically work with any lightweight model, but it's best to use a middle-of-the-road model just to prevent hallucinations.
   - **Request mode** - where you want the requests to fire from. I'd personally recommend using browser mode to inspect the payloads, but if you run into a CORS issue then use server.
2. Then just click **Start Benchmark** and watch it go. **Reports** keeps every past run if you need to look back.

## Updating the question bank (advanced)

SignalBench ships with pre-built questions and will be updated into the future for questions in the future. However, if it isn't adequate, replace the questions with your own.

`src/questions.js` holds all three question sets:

- `STABILITY_LADDER` - short questions that all LLMs should get right.
- `TIMELINE_STANDARD` / `TIMELINE_ADVANCED` - knowledge cutoff test. Guidelines:
  1. Only use facts that couldn't be known long before their date (outcomes,
     not pre-announced plans).
  2. Prefer open-recall short answers over leading true/false phrasing for
     anything a model could plausibly guess-agree with.
- `LONG_TPS_QUESTION` - the optional final long-form prompt. Highly recommended for more reliable TPS testing.
- `NO_SEARCH_SYSTEM_PROMPT` - the system message sent with every question
  telling the model not to reach for a search/browsing tool. You shouldn't really ever change this.