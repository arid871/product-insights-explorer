# Product Insights Explorer

A small merchandising line-plan screen with insight cards, cited answers and a status page. Built after reading the Nike Software Engineer I posting (R-97300, CPI Reporting & Intelligence), as a demo of the kind of work it describes: adding decision-support insights to a web app used by merchandisers, designers and product developers.

**All data is invented. This project is not affiliated with Nike and uses no Nike branding.**

Demo video: [demo.mp4](demo.mp4) (36 seconds)

## What it does

- **Line plan:** a sortable, filterable table of 22 made-up styles across 2 colorways and 4 regions (176 rows), with weekly units, 4-week trend, weeks of cover and sell-through.
- **Insight cards:** overstock, stock-out risk, slipping categories and price overlap. Each card links to the exact rows behind it, and selecting one filters the table to those rows.
- **Ask the data:** type a question such as "Which categories are slipping in the Northeast?". The answer is computed from the rows with fixed rules, shows how it was calculated, and highlights the rows it cites. Questions it can't support get a plain "can't answer" with no cited rows.
- **Explain with Claude (optional):** rewords an answer in plain language using only the cited rows. It is off unless the viewer has Claude available, and the computed answer is always shown first.
- **Status and tests page:** evaluation results, p95 answer time, health state and structured logs.

## Design choices

- **Answers are traceable.** Numbers come from code, not from a model. An LLM only rewords on request, so it can't invent figures.
- **The question box is tested.** `evalset.js` holds 11 cases. Each recomputes the correct answer from the raw rows with plain loops, independent of `core.js`, and checks the numbers and cited rows. While building this, the eval caught a real routing bug ("How many units are we selling" was being treated as a top-sellers question). It runs in Node and on the status page.
- **Small, separate modules.** `core.js` has no DOM code: data, insights, answers and logging are pure functions behind a clear interface, so they can move behind an API unchanged.
- **Production-support habits.** Every data load, insight run and question is logged with timing. The status page flags Degraded when any eval fails or p95 answer time reaches 50 ms.

## Run the tests

```
node test.js
```

17 unit tests plus the 11-case evaluation set. No dependencies.

## Run it

Open `index.html` in a browser. It loads React 18.3.1 and htm from a CDN and is otherwise self-contained.

## How this would map to AWS

This demo runs as a static page with no backend, and it is not deployed on AWS. It is structured to move there without rewriting the logic:

| Piece | AWS target |
|---|---|
| Static front end | S3 plus CloudFront |
| `answer()` and `computeInsights()` | Lambda functions behind API Gateway (REST) |
| Product rows | DynamoDB table keyed by region and style, or Parquet in S3 queried with Athena |
| `createLogger()` events | CloudWatch Logs (already structured JSON-shaped), with a metric filter on answer time |
| Status page alert rule | CloudWatch alarm on p95 latency and a scheduled eval run |

## Files

- `index.html`: the app, with core and eval inlined so it works as one file
- `core.js`: data generation, insight rules, question answering, logger
- `evalset.js`: the evaluation set
- `test.js`: unit tests and eval runner
- `template.html`: the source of `index.html` before core and eval are inlined
