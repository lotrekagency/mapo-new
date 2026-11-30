import { defineEventHandler, setResponseHeader } from "h3";
import { MAPO_AI_CONTRACT_VERSION } from "../../shared/gateway";
import type { MapoAiStatus } from "../../shared/gateway";
import { readMapoAiCaller } from "../auth/nitro";
import { mapoAiLinksAreOn } from "../links/nitro";
import {
  mapoAiMediaAreOn,
  mapoAiMediaFilesAreOn,
  mapoAiMediaFolder,
} from "../media/nitro";
import { mapoAiReaderStatuses } from "../readers/nitro";
import { mapoAiSearchMode } from "../search/nitro";
import { mapoAiPreference, mapoAiUserPolicy } from "../run/nitro";
import { writeIsOn } from "../run/run";
import { providerStatuses } from "../run/policy";
import { mapoAiStorageState } from "../storage/nitro";

/**
 * `GET /_mapo/ai/status`: what the gateway offers the signed-in user: the
 * providers `run` may call for them, with their models and, for those that
 * call with a key, where their key comes from (never the key); the
 * defaults, the limits, the formats `read` takes, whether `read/link`
 * reads the pages of links, whether sources give their media and `media`
 * fetches them, whether `media/check` checks the operator's files, the
 * folder of the media library Magic Fill uploads into at first, where
 * `search` finds a record's pages on the web, and whether `run` writes a
 * record's texts; to the AI's admins
 * also the state of its storage. Like every route of the gateway it
 * answers 401 without a session, and 503 when the admins' keys are stored
 * and cannot be read.
 *
 * A user the app's rules refuse gets an answer, not an error: `allowed:
 * false`, and nothing of what the AI offers. A page asks `status` to know
 * whether to offer the AI at all, and a refusal is a normal answer to that
 * question: as a 403, every page that asks would handle an error, and
 * through `$mapoFetch` show Mapo's permission-denied message. The routes
 * that act refuse such a user with a 403. The answer is the user's own, so
 * nothing may keep it.
 */
export default defineEventHandler(async (event): Promise<MapoAiStatus> => {
  setResponseHeader(event, "cache-control", "no-store");
  const caller = await readMapoAiCaller(event);
  const status: MapoAiStatus = {
    contract: MAPO_AI_CONTRACT_VERSION,
    allowed: caller.allowed,
    admin: caller.admin,
  };
  if (caller.admin) status.storage = mapoAiStorageState(event);
  if (!caller.allowed) return status;
  const policy = await mapoAiUserPolicy(event, caller.user);
  status.providers = providerStatuses(policy);
  if (policy.defaults) status.default = policy.defaults;
  const preference = await mapoAiPreference(event, caller.user.id);
  if (preference) status.preference = preference;
  status.limits = { ...policy.options.limits };
  status.readers = mapoAiReaderStatuses(event);
  status.links = mapoAiLinksAreOn(event);
  status.media = mapoAiMediaAreOn(event);
  status.mediaFiles = mapoAiMediaFilesAreOn(event);
  status.mediaFolder = mapoAiMediaFolder(event);
  const search = mapoAiSearchMode(policy);
  if (search) status.search = search;
  if (writeIsOn(policy.options)) status.write = true;
  return status;
});
