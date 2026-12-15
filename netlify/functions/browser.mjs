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

    // Accept either URL or query from Roblox.
    const url = String(body.url || body.query || "").trim();

    if (!url || url.length > 1000) {
      return Response.json(
        { error: "Invalid website URL" },
        { status: 400 }
      );
    }

    let endpoint;

    try {
      endpoint = new URL("/browse", browserUrl);
    } catch {
      return Response.json(
        { error: "Invalid browser server URL" },
        { status: 500 }
      );
    }

    if (!["https:", "http:"].includes(endpoint.protocol)) {
      return Response.json(
        { error: "Invalid browser server URL" },
        { status: 500 }
      );
    }

    console.log("[VerityBrowser] Forwarding:", url);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-verity-secret": browserSecret
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(45000)
    });

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      data = { error: responseText.slice(0, 500) };
    }

    if (!response.ok) {
      console.error(
        "[VerityBrowser] Render error:",
        response.status,
        data
      );

      return Response.json(
        {
          error: data.error || "Browser server failed",
          renderStatus: response.status
        },
        { status: 502 }
      );
    }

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
    console.error("[VerityBrowser] Connection error:", error);

    return Response.json(
      {
        error: error.name === "TimeoutError"
          ? "Browser request timed out"
          : "Browser connection failed"
      },
      { status: 502 }
    );
  }
};
```
