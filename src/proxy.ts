import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";

const isLogin = createRouteMatcher(["/login"]);
const isProtected = createRouteMatcher(["/field(.*)"]);

export default convexAuthNextjsMiddleware(
  async (request, { convexAuth }) => {
    if (isLogin(request) && (await convexAuth.isAuthenticated())) {
      return nextjsMiddlewareRedirect(request, "/");
    }
    if (isProtected(request) && !(await convexAuth.isAuthenticated())) {
      const callback = `${request.nextUrl.pathname}${request.nextUrl.search}`;
      const q = new URLSearchParams({ callbackUrl: callback });
      return nextjsMiddlewareRedirect(request, `/login?${q.toString()}`);
    }
    return;
  },
  { cookieConfig: { maxAge: 60 * 60 * 24 * 30 } },
);

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
