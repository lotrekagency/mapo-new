/**
 * The body of `POST /_mapo/ai/search`, read as outside data: JSON only,
 * up to a size the limits allow, then checked with zod. The record's values
 * are read later, field by field, by the fields the AI may see
 * (`record.ts`); here they are only an object of keys.
 */

import { createError } from "h3";
import type { H3Event } from "h3";
import { z } from "zod";
import {
  MAPO_AI_MAX_SEARCH_QUERY,
  MAPO_AI_MAX_SITE,
} from "../../shared/gateway";
import type { MapoAiLimits, MapoAiSearchRequest } from "../../shared/gateway";
import { readJsonBody } from "../body";
import { ENTITY, RUN_BODY_BASE_BYTES, capped } from "../run/request";

/** Bytes the record's values may take in a body: a form's, rich text included. */
export const RECORD_BODY_BYTES = 512 * 1024;

const SEARCH_REQUEST = z.strictObject({
  entity: ENTITY,
  // A key such as `__proto__` is dropped by zod's records, never assigned.
  record: z.record(z.string().max(300), z.unknown()),
  query: z.string().max(MAPO_AI_MAX_SEARCH_QUERY).optional(),
  instructions: z.string().optional(),
  site: z.string().max(MAPO_AI_MAX_SITE).optional(),
  language: z.string().min(1).max(35).optional(),
  provider: z
    .strictObject({
      id: z.string().min(1).max(64).optional(),
      model: z.string().min(1).max(200).optional(),
    })
    .optional(),
  existing: z.boolean().optional(),
}) satisfies z.ZodType<MapoAiSearchRequest>;

/**
 * Reads the request of `search`, or the error that refuses it:
 * - 415 when the body is not JSON by its `Content-Type`;
 * - 413 when it is larger than the limits allow, or its instructions
 *   longer than `maxInstructionsChars`;
 * - 400 when it is not a request of `search`: the first problem's path in
 *   the message, never a value; or an entity without a description.
 * @throws H3Error 400, 413 or 415
 */
export async function readSearchRequest(
  event: H3Event,
  limits: MapoAiLimits,
): Promise<MapoAiSearchRequest> {
  const most =
    RUN_BODY_BASE_BYTES +
    RECORD_BODY_BYTES +
    6 * (limits.maxInstructionsChars + MAPO_AI_MAX_SEARCH_QUERY);
  const body = await readJsonBody(event, most);
  const parsed = SEARCH_REQUEST.safeParse(body);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    const path = issue?.path.length ? issue.path.join(".") : "body";
    throw createError({
      statusCode: 400,
      statusMessage: "Not a request of search",
      data: {
        path: capped(path),
        problem: capped(issue?.message ?? "invalid"),
      },
    });
  }
  const request = parsed.data;
  const { entity } = request;
  if (entity.schema === undefined && entity.fields === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: "Not a request of search",
      data: { problem: "the entity needs a schema or fields" },
    });
  }
  const instructionChars = request.instructions?.length ?? 0;
  if (instructionChars > limits.maxInstructionsChars) {
    throw createError({
      statusCode: 413,
      statusMessage:
        limits.maxInstructionsChars === 0
          ? "This app takes no instructions from the operator"
          : `The instructions have more than ${limits.maxInstructionsChars} characters`,
    });
  }
  return request;
}
