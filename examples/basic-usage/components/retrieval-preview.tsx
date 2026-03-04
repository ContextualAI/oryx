"use client";

import axios from "axios";
import { XIcon } from "lucide-react";

import {
  Oryx,
  type OryxRetrievalPreviewFetcher,
  type OryxRetrievalPreviewMetadata,
} from "@contextualai/oryx-react";

import { IconButton } from "@/components/design-system/icon-button";
import { cn } from "@/lib/tailwind";

/**
 * Fetcher function for retrieval preview metadata.
 * Returns the raw content metadata from the API response.
 *
 * Uses datastoreId for fallback fetching when available (works during streaming).
 * Falls back to agent-scoped endpoint using messageId when datastoreId is not available.
 */
const fetchRetrievalMetadata: OryxRetrievalPreviewFetcher<
  Record<string, unknown>
> = async ({ contentId, messageId, extras }) => {
  const datastoreId = extras?.datastoreId as string | undefined;
  const params = new URLSearchParams();
  params.set("contentId", contentId);

  // Prefer datastore endpoint when datastoreId is available (works during streaming)
  if (datastoreId) {
    params.set("datastoreId", datastoreId);
  } else {
    params.set("messageId", messageId);
  }

  const { data } = await axios.get(`/api/retrieval-info?${params.toString()}`);
  const first = data.content_metadatas?.[0] ?? null;

  if (!first) {
    throw new Error("No metadata found for this retrieval.");
  }
  return first;
};

type RetrievalPreviewProps = {
  /**
   * Content ID of the retrieval to preview.
   */
  contentId: string;
  /**
   * Message ID associated with the retrieval.
   */
  messageId: string;
  /**
   * Extras from the retrieval (e.g., datastoreId).
   */
  extras?: Record<string, unknown>;
  /**
   * Callback when the close button is clicked.
   */
  onClose: () => void;
};

/**
 * Component that renders a retrieval preview using Oryx.RetrievalPreview primitives.
 * Includes a header with the document name and close button.
 */
export function RetrievalPreview({
  contentId,
  messageId,
  extras,
  onClose,
}: RetrievalPreviewProps) {
  return (
    <Oryx.RetrievalPreview.Root
      contentId={contentId}
      messageId={messageId}
      fetcher={fetchRetrievalMetadata}
      extras={extras}
    >
      <div
        className={cn(
          "w-full h-11 shrink-0 flex items-center justify-between px-3.5 gap-3",
          "border-b bg-neutral-50",
        )}
      >
        <h2 className={"text-sm font-medium text-neutral-900 truncate"}>
          <Oryx.RetrievalPreview.DocumentName />
        </h2>
        <IconButton onClick={onClose} className={"-mx-1"}>
          <XIcon
            size={14}
            strokeWidth={2}
            className={"shrink-0 text-neutral-900"}
          />
        </IconButton>
      </div>

      <div className={"w-full min-h-0 flex-1 overflow-y-auto"}>
        <Oryx.RetrievalPreview.Loading>
          <div className={"flex items-center justify-center p-8"}>
            <div className={"text-sm text-neutral-600"}>Loading preview...</div>
          </div>
        </Oryx.RetrievalPreview.Loading>

        <Oryx.RetrievalPreview.Error>
          <div
            className={
              "rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
            }
          >
            <Oryx.RetrievalPreview.ErrorMessage />
          </div>
        </Oryx.RetrievalPreview.Error>

        <Oryx.RetrievalPreview.Content
          render={(metadata: OryxRetrievalPreviewMetadata) => {
            // Prefer image if available (PDFs, HTML, etc.)
            if (metadata.page_img) {
              return <Oryx.RetrievalPreview.Image />;
            }
            // Fall back to text content (tabular, plain text, etc.)
            if (metadata.content_text) {
              const text = metadata.content_text;
              // Try to parse as JSON for tabular data
              try {
                const parsed = JSON.parse(text);
                if (parsed.data && Array.isArray(parsed.data)) {
                  return (
                    <div className="p-4 overflow-x-auto">
                      {parsed.query && (
                        <pre className="mb-4 p-3 bg-neutral-100 rounded text-xs overflow-x-auto">
                          {parsed.query}
                        </pre>
                      )}
                      <table className="w-full text-sm border-collapse">
                        {parsed.columns && (
                          <thead>
                            <tr className="bg-neutral-100">
                              {parsed.columns.map((col: string, i: number) => (
                                <th
                                  key={i}
                                  className="border p-2 text-left font-medium"
                                >
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                        )}
                        <tbody>
                          {parsed.data.map((row: any[], rowIdx: number) => (
                            <tr key={rowIdx}>
                              {(Array.isArray(row) ? row : [row]).map(
                                (cell, cellIdx) => (
                                  <td key={cellIdx} className="border p-2">
                                    {cell === null ? "NULL" : String(cell)}
                                  </td>
                                ),
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
              } catch {
                // Not JSON, render as plain text
              }
              return (
                <div className="p-4">
                  <pre className="whitespace-pre-wrap text-sm">{text}</pre>
                </div>
              );
            }
            // No content available
            return (
              <div className="p-4 text-sm text-neutral-600">
                No preview available for this content.
              </div>
            );
          }}
        />
      </div>
    </Oryx.RetrievalPreview.Root>
  );
}
