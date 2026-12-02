// Netlify Function v2: every /api/ route of the Adventure Passport server. Logic lives in src/server/passport.
import { handleNetlify, type NetlifyContextLike } from "../../src/server/passport/netlify";

export default async (req: Request, context: NetlifyContextLike): Promise<Response> =>
  handleNetlify(req, context);

export const config = {
  path: [
    "/api/session",
    "/api/session/signout",
    "/api/access/activate",
    "/api/access/restore",
    "/api/progress",
    "/api/premium/adventures",
    "/api/premium/summary",
    "/api/previews",
    "/api/previews/match",
    "/api/discovery/match",
    "/api/library/catalogue",
    "/api/library/premium",
    "/api/library/engine",
    "/api/auth/config",
    "/api/auth/signin/request",
    "/api/auth/first-access/request",
    "/api/auth/redeem",
    "/api/auth/email/link",
    "/api/account/export",
    "/api/account/delete",
    "/api/push/config",
    "/api/push/subscribe",
    "/api/push/devices",
    "/api/push/primary",
    "/api/notifications",
    "/api/notifications/prefs",
    "/api/schedule",
    "/api/schedule/*",
  ],
};
