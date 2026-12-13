
export default async (req) => {
  if (req.method !== "POST") {
    return Response.json(
      { error: "POST required" },
      { status: 405 }
    );
  }

  const relaySecret = process.env.RELAY_SHARED_SECRET;
  const browserUrl = process.env.BROWSER_SERVER_URL;
  const browserSecret = process.env.BROWSER_SERVER_SECRET;

  if (!relaySecret || !browserUrl || !browserSecret) {
    return Response.json(
      { error: "Browser is not configured" },
      { status: 500 }
    );
  }

  if (req.headers.get("x-verity-secret") !== relaySecret) {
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
        { error: "Invalid query" },
        { status: 400 }
      );
    }

    const endpoint = new URL("/browse", browserUrl);

    if (!["https:", "http:"].includes(endpoint.protocol)) {
      return Response.json(
        { error: "Invalid browser server URL" },
        { status: 500 }
      );
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-verity-secret": browserSecret
      },
      body: JSON.stringify({ url: query }),
      signal: AbortSignal.timeout(45000)
    });

    if (!response.ok) {
      console.error(
        "[VerityBrowser] Browser server error:",
        response.status
      );

      return Response.json(
        { error: "Browser server failed" },
        { status: 502 }
      );
    }

    const data = await response.json();

    if (!Array.isArray(data.results)) {
      return Response.json(
        { error: "Invalid browser response" },
        { status: 502 }
      );
    }

    const results = data.results.slice(0, 5).map(item => ({
      title: String(item.title || "").slice(0, 200),
      url: String(item.url || "").slice(0, 1000),
      content: String(item.content || "").slice(0, 5000)
    }));

    console.log(
      "[VerityBrowser] Received",
      results.length,
      "pages"
    );

    return Response.json({ results });

  } catch (error) {
    console.error("[VerityBrowser] Error:", error);

    return Response.json(
      { error: "Browser connection failed" },
      { status: 500 }
    );
  }
};
