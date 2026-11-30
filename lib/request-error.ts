export function requestErrorMessage(error: unknown, fallback = "The request failed. Please try again."): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (/expired|session.*not found|analysis not found|snapshot.*no longer/i.test(message)) return "This repository session has expired. Start a new scan to continue.";
  if (/RESOURCE_EXHAUSTED|quota|rate.limit|\b429\b/i.test(message)) return "The service rate limit or quota has been reached. Wait before retrying, or check your API key and quota in Settings.";
  if (/API_KEY_INVALID|api key.*(?:invalid|not valid)|UNAUTHENTICATED|\b401\b/i.test(message)) return "The API key was rejected. Check the key in Settings before retrying.";
  if (/GitHub API error: 404/i.test(message)) return "GitHub could not find this public repository. Check the owner and repository name.";
  if (/GitHub API error: 403/i.test(message)) return "GitHub denied the request or its API rate limit was reached. Wait and retry, or check the server's GitHub token.";
  if (/fetch failed|failed to fetch|network|ECONN|ENOTFOUND|EAI_AGAIN/i.test(message)) return "Could not connect to the service. Check your connection and the server's network access, then retry.";
  if (/timeout|timed out|deadline|aborted/i.test(message)) return "The request timed out. Please retry; a smaller repository may finish faster.";
  return message || fallback;
}
