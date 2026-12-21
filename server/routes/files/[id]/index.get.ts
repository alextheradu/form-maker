export default defineEventHandler((event) => sendRedirect(event, `/files/${getRouterParam(event, "id")}/file`, 301));
