import { chooseFolder, directVideo, inspectVideo, listFolder } from "@/server/local-video-library";
import { compatibleLocalVideo, localSubtitle } from "@/server/local-video-stream";
import { assertLocalRequest, LocalVideoError } from "@/server/local-video-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(request: Request) {
  try {
    if (process.env.K45_LOCAL_VIDEOS !== "1") throw new LocalVideoError("Start the website with npm run dev or npm start to enable Local Videos on this computer.", 403);
    assertLocalRequest(request);
    const query = new URL(request.url).searchParams;
    const op = query.get("op") ?? "library";
    if (request.method === "POST") {
      if (op !== "folder") throw new LocalVideoError("Unknown local video operation.");
      if (Number(request.headers.get("content-length")) > 8192) throw new LocalVideoError("Folder request is too large.", 413);
      const text = await request.text();
      if (text.length > 8192) throw new LocalVideoError("Folder request is too large.", 413);
      const body = JSON.parse(text);
      return Response.json(await chooseFolder(body.folder), { headers: { "Cache-Control": "no-store" } });
    }
    if (op === "library") return Response.json(await listFolder(), { headers: { "Cache-Control": "no-store" } });
    const id = query.get("id") ?? "";
    if (op === "inspect") return Response.json(await inspectVideo(id, request.signal), { headers: { "Cache-Control": "no-store" } });
    if (op === "media") return await directVideo(id, request);
    if (op === "compatible") return await compatibleLocalVideo(id, request);
    if (op === "subtitle") return await localSubtitle(id, request);
    throw new LocalVideoError("Unknown local video operation.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Local media request failed.";
    return Response.json({ error: message, operation: new URL(request.url).searchParams.get("op") ?? "library" }, {
      status: error instanceof LocalVideoError ? error.status : 500, headers: { "Cache-Control": "no-store" },
    });
  }
}

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
