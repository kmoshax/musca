export const NAV = {
  home: ["Home", "Start", "Dashboard", "Overview", "الرئيسية", "البداية"],
  items: ["Products", "Catalog", "Items", "Browse", "Shop", "Listings", "المنتجات", "تصفح"],
  create: ["New listing", "Create", "Add item", "Sell something", "List an item", "إضافة", "بيع منتج"],
  settings: ["Settings", "Preferences", "Account", "الإعدادات", "الحساب"],
  logout: ["Log out", "Sign out", "تسجيل الخروج"],
} as const;

export const ACTIONS = {
  login: ["Log in", "Sign in", "Continue", "دخول", "تسجيل الدخول"],
  search: ["Search", "Find", "Go", "بحث", "ابحث"],
  save: ["Save", "Add to cart", "Bookmark", "Keep", "Add to list", "حفظ", "أضف للسلة"],
  submit: ["Next", "Publish", "Submit", "Continue", "Post", "Done", "نشر", "التالي"],
  apply: ["Apply", "Update", "Save changes", "تطبيق", "حفظ التغييرات"],
} as const;

export const PLACEHOLDERS = {
  search: ["Search", "Search products", "What are you looking for?", "Find items", "ابحث هنا"],
  user: ["Username", "Email or phone", "User", "اسم المستخدم"],
  pass: ["Password", "كلمة السر"],
} as const;

export type FieldKind = "text" | "number" | "select" | "textarea";

export const FIELDS: { key: string; kind: FieldKind; labels: string[]; options?: string[] }[] = [
  { key: "title", kind: "text", labels: ["Title", "Name", "What are you selling?", "العنوان"] },
  { key: "price", kind: "number", labels: ["Price", "Amount", "Cost", "السعر"] },
  {
    key: "category",
    kind: "select",
    labels: ["Category", "Type", "Section", "الفئة"],
    options: ["Electronics", "Home", "Clothing", "Toys", "Books"],
  },
  {
    key: "condition",
    kind: "select",
    labels: ["Condition", "State", "الحالة"],
    options: ["New", "Used - like new", "Used - good", "Used - fair"],
  },
  { key: "description", kind: "textarea", labels: ["Description", "Details", "About this item", "الوصف"] },
  { key: "location", kind: "text", labels: ["Location", "City", "Where", "المدينة"] },
];

export const ADJECTIVES = ["red", "small", "wireless", "vintage", "smart", "wooden", "leather", "portable", "silver", "classic"];
export const NOUNS = ["lamp", "headphones", "chair", "watch", "backpack", "camera", "kettle", "jacket", "speaker", "desk"];

export const TOGGLES = [
  ["Email notifications", "إشعارات البريد"],
  ["Dark mode", "الوضع الداكن"],
  ["Private profile", "حساب خاص"],
] as const;
