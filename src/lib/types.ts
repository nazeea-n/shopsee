export type Category =
  | "Mobiles"
  | "Laptops and Computers"
  | "Electronics"
  | "Fashion"
  | "Men's Clothing"
  | "Women's Clothing"
  | "Home and Kitchen"
  | "Beauty and Personal Care"
  | "Books"
  | "Accessories";

export type Product = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  fullDescription: string;
  price: number;
  originalPrice: number;
  rating: number;
  reviewCount: number;
  stock: number;
  availability: "In stock" | "Out of stock";
  image: string | null;
  badge?: string;
  sizes?: string[];
  colors?: string[];
  createdAt: string;
};

export type CartLine = { productId: string; quantity: number; size?: string; color?: string };
