# Run the local browser checks

Use Node.js 22.18.0 or a newer 22.x release and run the npm commands from the repository root. The first setup needs network access to download the locked packages and Chromium.

```sh
npm --prefix frontend ci
npm --prefix e2e ci
npx --prefix e2e playwright install chromium
```

Keep port 4173 free. Outside CI, Playwright can reuse a running server and inherit its settings. Let [Playwright](../e2e/playwright.config.ts) start Vite at `http://127.0.0.1:4173` so the tests use local mock routes for sign-in and API calls. You can leave the backend stopped.

```sh
npm --prefix e2e test
```

The six Chromium tests cover sign-in feedback, accessibility, the PDF-to-quiz flow, saved answers and source-page caching. Passing these checks verifies browser behavior with simulated responses. Live services require separate testing.

## Diagnose a failure

- If Chromium is missing, repeat the browser installation step after installing the locked dependencies.
- If Vite fails to start, check port 4173 and the frontend installation.
- If an assertion fails, inspect the trace, screenshot or video under `e2e/test-results/`. To watch just the saved-answer test, run `npm --prefix e2e run test:headed -- short-answer-history.spec.ts`.
