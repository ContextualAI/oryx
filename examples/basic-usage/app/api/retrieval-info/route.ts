import { NextRequest, NextResponse } from "next/server";

import { CONTEXTUAL_AGENT_ID, CONTEXTUAL_API_KEY } from "@/lib/constants";

const CONTEXTUAL_API_BASE_URL =
  process.env.CONTEXTUAL_API_BASE_URL ?? "https://api.contextual.ai";

/**
 * Proxy endpoint for retrieval info requests.
 * Supports two strategies:
 * 1. Agent-scoped (default): Uses messageId to fetch via agent endpoint
 * 2. Datastore-scoped (fallback): Uses datastoreId when messageId is not yet valid
 */
export async function GET(request: NextRequest) {
  if (!CONTEXTUAL_API_KEY) {
    return NextResponse.json(
      { error: "CONTEXTUAL_API_KEY is not configured on the server." },
      { status: 500 },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const messageId = searchParams.get("messageId");
  const contentId = searchParams.get("contentId");
  const datastoreId = searchParams.get("datastoreId");

  if (!contentId) {
    return NextResponse.json(
      { error: "Missing required query parameter: contentId" },
      { status: 400 },
    );
  }

  // If datastoreId is provided, use the datastore endpoint (works during streaming)
  if (datastoreId) {
    try {
      const url = new URL(
        `${CONTEXTUAL_API_BASE_URL}/v1/datastores/${datastoreId}/contents/${contentId}/metadata`,
      );

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${CONTEXTUAL_API_KEY}`,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn("Datastore content fetch failed.", {
          status: response.status,
          body: errorText,
        });
        return NextResponse.json(
          { error: `API responded with ${response.status}: ${errorText}` },
          { status: response.status },
        );
      }

      const data = await response.json();
      // Wrap in content_metadatas array to match agent endpoint response shape
      return NextResponse.json({ content_metadatas: [data] });
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : "Unknown error occurred",
        },
        { status: 500 },
      );
    }
  }

  // Otherwise use the agent-scoped endpoint (requires valid messageId)
  if (!CONTEXTUAL_AGENT_ID) {
    return NextResponse.json(
      { error: "CONTEXTUAL_AGENT_ID is not configured on the server." },
      { status: 500 },
    );
  }

  if (!messageId) {
    return NextResponse.json(
      {
        error:
          "Missing required query parameter: messageId (or provide datastoreId)",
      },
      { status: 400 },
    );
  }

  try {
    // Build URL with content_ids as array parameter
    // The API expects content_ids as an array, so we pass it multiple times
    const url = new URL(
      `${CONTEXTUAL_API_BASE_URL}/v1/agents/${CONTEXTUAL_AGENT_ID}/query/${messageId}/retrieval/info`,
    );
    url.searchParams.append("content_ids", contentId);

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${CONTEXTUAL_API_KEY}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.warn("Retrieval info proxy failed.", {
        status: response.status,
        body: errorText,
      });
      return NextResponse.json(
        { error: `API responded with ${response.status}: ${errorText}` },
        { status: response.status },
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
      },
      { status: 500 },
    );
  }
}
