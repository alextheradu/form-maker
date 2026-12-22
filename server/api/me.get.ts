export default defineEventHandler(async (event) => {
  const user = await getUser(event);
  return {
    user: user ? { id: user.id, name: user.name, email: user.email, slackId: user.slackId, verificationStatus: user.verificationStatus } : null,
    // `ready`: AI can be used. `own`: with a key they added. `asked`: they've been offered to add one.
    ai: { ready: !!user && !!aiKeyFor(user), own: !!user?.aiKey, asked: !!user && user.aiKey !== null },
    canCreate: canCreateForms(user),
    isAdmin: isAdmin(user),
  };
});
