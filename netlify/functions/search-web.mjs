// netlify/functions/search-web.mjs
// Netlify function for server-side web search using the Tavily Search API.
// Configure TAVILY_API_KEY and RELAY_SHARED_SECRET in Netlify environment variables.

const json = (statusCode, body) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Use POST" });
  }

  const headers = event.headers || {};
  const providedSecret = headers["x-relay-secret"] || headers["X-Relay-Secret"];
  if (
    !process.env.RELAY_SHARED_SECRET ||
    providedSecret !== process.env.RELAY_SHARED_SECRET
  ) {
    return json(401, { error: "Unauthorized" });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Invalid JSON body" });
  }

  const query = typeof payload.query === "string" ? payload.query.trim() : "";
  if (!query) {
    return json(400, { error: "Missing query" });
  }
  if (query.length > 500) {
    return json(400, { error: "Query must be 500 characters or fewer" });
  }

  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return json(500, { error: "Server misconfigured: TAVILY_API_KEY not set" });
  }

  const requestedMaxResults = Number(payload.maxResults);
  const maxResults = Number.isInteger(requestedMaxResults)
    ? Math.min(Math.max(requestedMaxResults, 1), 10)
    : 5;
  const searchDepth = payload.searchDepth === "advanced" ? "advanced" : "basic";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: searchDepth,
        max_results: maxResults,
        include_answer: true,
      }),
      signal: controller.signal,
    });

    const responseBody = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Tavily search failed:", response.status);
      return json(502, { error: "Web search provider failed" });
    }

    return json(200, {
      query,
      answer: responseBody?.answer || null,
      results: Array.isArray(responseBody?.results)
        ? responseBody.results.map(({ title, url, content, score }) => ({
            title,
            url,
            content,
            score,
          }))
        : [],
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      return json(504, { error: "Web search timed out" });
    }
    console.error("Unexpected web search error:", error);
    return json(502, { error: "Unable to complete web search" });
  } finally {
    clearTimeout(timeout);
  }
};
