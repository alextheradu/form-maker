declare module "#auth-utils" {
  interface User {
    /** Our user id (uuid). */
    id: string;
    hcaId: string;
    name: string | null;
    email: string | null;
    slackId: string | null;
  }
  interface SecureSessionData {
    hcaAccessToken?: string;
  }
}

export {};
