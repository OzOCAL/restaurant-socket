export type ProductDraft = {
  name: string;
  description: string;
  price: number;
  category: string;
};

export type UserDraft = {
  username: string;
  role: import("@fil-rouge/shared").RoleType;
  password: string;
};
