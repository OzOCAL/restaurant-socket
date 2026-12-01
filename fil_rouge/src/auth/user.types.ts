import type { RoleType } from '@fil-rouge/shared';

export type AuthenticatedUser = {
  id: string;
  username: string;
  role: RoleType;
};
