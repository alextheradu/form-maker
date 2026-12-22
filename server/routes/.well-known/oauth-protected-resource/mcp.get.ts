export default defineEventHandler((event) => {
  openToAll(event);
  return resourceMetadata();
});
