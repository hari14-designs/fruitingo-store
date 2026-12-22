// Fruitingo shared data types (mirrors the localStorage data model)

export interface NutritionDetails {
  calories?: number | null;
  protein?: number | null;
  carbohydrates?: number | null;
  dietaryFibre?: number | null;
  potassium?: number | null;
  iron?: number | null;
  calcium?: number | null;
  fat?: number | null;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  strikePrice?: number | null;
  weight: string;
  desc: string;
  nutrition?: string;
  image: string;
  rating?: number;
  reviewsCount?: number;
  tag?: string;
  stockStatus?: 'in-stock' | 'low-stock' | 'out-of-stock' | string;
  stockQuantity?: number;
  nutritionDetails?: NutritionDetails;
  ingredients?: string;
  storageInstructions?: string;
  healthBenefits?: string[];
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  weight: string;
  image: string;
  qty: number;
}

export interface Address {
  id?: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  image: string;
  weight?: string;
}

export interface Order {
  orderId: string;
  date: string;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
  };
  items: CartItem[];
  subtotal: number;
  discount?: number;
  total: number;
  paymentMethod: string;
  status: string;
}

export interface CustomerNotification {
  id: string | number;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export interface Customer {
  customerId: string;
  userId: string;
  mobile: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  hasPassword?: boolean;
  email?: string;
  gender?: string;
  dob?: string;
  joinedDate: string;
  joinedTime?: string;
  status: 'Active' | 'Blocked' | string;
  password?: string;
  addresses?: Address[];
  wishlist?: WishlistItem[];
  orders?: Order[];
  notifications?: CustomerNotification[];
}

export interface Review {
  id: string;
  name: string;
  role: string;
  rating: number;
  text: string;
  avatar: string;
  pinned: boolean;
  createdAt: number;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  date: string;
  status: string;
  createdAt: number;
}

export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  type: string;
  recipients: string[];
  sentTo: string;
  status: string;
  createdAt: string;
  createdTime: string;
}

export interface AdminAuth {
  username: string;
  password: string;
}

export interface SecurityActivityEntry {
  date: string;
  time: string;
  action: string;
  status: string;
}

export interface AdminSecurity {
  username: string;
  adminEmail?: string;
  recoveryEmail?: string;
  lastEmailUpdated?: string;
  otpEnabled?: boolean;
  lastPasswordChanged?: { date: string; time: string } | null;
  passwordChangeCount?: number;
  passwordResetCount?: number;
  lastSuccessfulLogin?: string | null;
  failedLoginCount?: number;
  loginHistory?: SecurityActivityEntry[];
  otp?: {
    enabled: boolean;
    expiry: number;
    maxAttempts: number;
    maxResend: number;
  };
}
