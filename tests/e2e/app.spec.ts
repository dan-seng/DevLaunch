import { test, expect, type Page } from "@playwright/test";

const analysis = {
  analysisId: "analysis_123_e2e", projectName: "demo", summary: "", readme: "", repoPath: "/test/source",
  repository: { name: "demo", fullName: "owner/demo", owner: "owner", description: "Demo project", defaultBranch: "main", stars: 0, language: "TypeScript" },
  frameworks: { frontend: "React", backend: null, database: null, authentication: null, deployment: null },
  languages: ["TypeScript"], languageDistribution: [{ name: "TypeScript", weight: 3 }],
  statistics: { files: 2, folders: 0, linesOfCode: 12, totalSize: 100 },
  structure: [{ name: "README.md", path: "README.md", type: "file" }, { name: "index.ts", path: "index.ts", type: "file" }],
  insights: { health: 41, documentation: 100, architecture: 100, maintainability: 0 },
  repositoryReadmeExcerpt: "# Demo\n## Setup\n## Usage", entryPoints: ["index.ts"], dependencies: ["react"],
};

async function prepare(page: Page) {
  await page.route("https://cdn.simpleicons.org/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>' }));
  await page.route("**/api/v1/analyze", (route) => route.fulfill({ contentType: "application/x-ndjson", body: JSON.stringify({ type: "result", data: analysis }) + "\n" }));
  await page.goto("/");
  await page.getByPlaceholder("owner/repository").fill("owner/demo");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByText("Repository health score", { exact: true })).toBeVisible();
}

test("analyze, inspect score, chat with typing reveal and download README", async ({ page }) => {
  await prepare(page);
  await page.getByText(/Score breakdown/).click();
  await expect(page.getByText("README documentation", { exact: true })).toBeVisible();
  const answer = "The entry point is index.ts. It imports React and starts the demo application. ".repeat(8);
  await page.route("**/api/v1/analysis/*/chat", (route) => route.fulfill({ json: { answer } }));
  await page.getByRole("button", { name: "AI Chat", exact: true }).click();
  const composer = page.getByPlaceholder("Ask about a feature, file, route, or code path…");
  const before = await composer.boundingBox();
  await composer.fill("Where does the application start?");
  await composer.press("Enter");
  await expect(page.getByText("AI response is appearing", { exact: true })).toBeAttached();
  await expect(page.getByText("AI response is appearing", { exact: true })).not.toBeAttached();
  await expect(page.getByText(answer.trim(), { exact: true })).toBeVisible();
  const after = await composer.boundingBox();
  expect(Math.abs(after!.y - before!.y)).toBeLessThan(2);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.route("**/api/v1/analysis/*/readme", (route) => route.fulfill({ json: { markdown: "# Demo project\n\nRun npm install." } }));
  await page.getByRole("button", { name: "README Generator", exact: true }).click();
  await page.getByRole("button", { name: "Generate README", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Demo project" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("README.md");
});

test("failed scan can be retried without re-entering the URL", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/analyze", (route) => {
    attempts++;
    return route.fulfill({ contentType: "application/x-ndjson", body: JSON.stringify(attempts === 1 ? { type: "error", message: "fetch failed" } : { type: "result", data: analysis }) + "\n" });
  });
  await page.goto("/");
  await page.getByPlaceholder("owner/repository").fill("owner/demo");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Analysis error" })).toContainText("network access");
  await page.getByRole("button", { name: "Retry analysis" }).click();
  await expect(page.getByText("Repository health score", { exact: true })).toBeVisible();
  expect(attempts).toBe(2);
});

test("README quota errors preserve valid content and offer retry", async ({ page }) => {
  await prepare(page);
  let calls = 0;
  await page.route("**/api/v1/analysis/*/readme", (route) => {
    calls++;
    return calls === 2 ? route.fulfill({ status: 429, json: { error: "RESOURCE_EXHAUSTED" } }) : route.fulfill({ json: { markdown: "# Valid README\n\nKeep this content." } });
  });
  await page.getByRole("button", { name: "README Generator", exact: true }).click();
  await page.getByRole("button", { name: "Generate README", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Valid README" })).toBeVisible();
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await expect(page.getByRole("alert", { name: "README error" })).toContainText("quota");
  await expect(page.getByRole("heading", { name: "Valid README" })).toBeVisible();
  await page.getByRole("button", { name: "Retry generation" }).click();
  await expect(page.getByRole("alert", { name: "README error" })).not.toBeAttached();
  expect(calls).toBe(3);
});

test("expired chat sessions show a rescan message and restore the question for retry", async ({ page }) => {
  await prepare(page);
  await page.route("**/api/v1/analysis/*/chat", (route) => route.fulfill({ status: 410, json: { error: "Analysis session expired or not found" } }));
  await page.getByRole("button", { name: "AI Chat", exact: true }).click();
  const composer = page.getByPlaceholder("Ask about a feature, file, route, or code path…");
  await composer.fill("Where is authentication?");
  await composer.press("Enter");
  await expect(page.getByText(/This repository session has expired/)).toBeVisible();
  await page.getByRole("button", { name: "Edit and retry" }).click();
  await expect(composer).toHaveValue("Where is authentication?");
});
