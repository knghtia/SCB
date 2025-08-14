export type Profile = {
  uid: string;
  email: string;
  name?: string;
  address?: string;
  phone?: string;
  theme?: 'light' | 'dark';
  notifications?: boolean;
};

export type Parcel = {
  id?: string;
  recipientId: string;
  courierId?: string | null;
  qrKeyId?: string | null;
  deliveryAddress?: string | null;
  status?: string | null;
  areaId?: string | null;
  serialNumber?: string | number | null;
  createdAt?: unknown;
  deliveredAt?: unknown;
  retrievedAt?: unknown;
};
