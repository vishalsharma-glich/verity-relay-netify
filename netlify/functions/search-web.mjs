
export default async (req) => {
  if (req.method !== "POST") {
    return Response.json(
      { error: "POST required" },
      { status: 405 }
    );
  }

  const secret = process.env.RELAY_SHARED_SECRET;
  const tavilyKey = process.env.TAVILY_API_KEY;

  if (!secret || !tavilyKey) {
    return Response.json(
      { error: "Search is not configured" },
      { status: 500 }
    );
  }

  if (req.headers.get("x-verity-secret") !== secret) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const query = String(body.query || "").trim();

    if (!query || query.length > 300) {
      return Response.json(
        { error: "Invalid search query" },
        { status: 400 }
      );
    }

    const response = await fetch(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${tavilyKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query,
          search_depth: "basic",
          topic: "general",
          max_results: 4,
          include_answer: false
        }),
        signal: AbortSignal.timeout(12000)
      }
    );

    if (!response.ok) {
      return Response.json(
        { error: "Search provider failed" },
        { status: 502 }
      );
    }

    const data = await response.json();

    const results = (data.results || []).map(item => ({
      title: String(item.title || "").slice(0, 200),
      url: String(item.url || "").slice(0, 1000),
      content: String(item.content || "").slice(0, 1200)
    }));

    return Response.json({ results });

  } catch (error) {
    return Response.json(
      { error: "Search request failed" },
      { status: 500 }
    );
  }
};
