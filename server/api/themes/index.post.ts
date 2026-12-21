import { themes } from "../../db/schema";
import { sanitizeTheme } from "../../../shared/theme/schema";

export default defineEventHandler(async (event) => {
  const user = await requireUser(event);
  const body = await readBody<{ name?: string; theme?: unknown; source?: Record<string, unknown> }>(event);
  const theme = sanitizeTheme(body?.theme);
  const name = (typeof body?.name === "string" && body.name.trim() ? body.name.trim() : theme.name).slice(0, 80);
  const source = body?.source && typeof body.source === "object" ? JSON.parse(JSON.stringify(body.source).slice(0, 2000) || "{}") : {};
  const [row] = await db.insert(themes).values({ ownerId: user.id, name, theme: { ...theme, name }, source }).returning();
  return row;
});
