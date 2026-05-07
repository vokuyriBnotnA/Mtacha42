export interface User {
  id: number;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  createdAt?: string;
}

export interface Profile {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  gender?: string;
  sexualPreference?: string;
  biography?: string;
  age?: number;
  location?: string;
  city?: string;
  country?: string;
  interests?: string[];
  fameRating?: number;
  photos?: Photo[];
  lastSeenAt?: string;
}

export interface Photo {
  id: number;
  filename: string;
  isProfilePicture: boolean;
  createdAt: string;
}

export interface RegisterData {
  email: string;
  username: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface Notification {
  id: number;
  type: 'like' | 'view' | 'message' | 'unlike' | 'match';
  message?: string | null;
  is_read: boolean;
  created_at: string;
  from_user_id?: number | null;
  from_username?: string | null;
  from_first_name?: string | null;
  from_last_name?: string | null;
}

export interface ChatMessage {
  id: number;
  senderId: number;
  text: string;
  timestamp: string;
}

export interface Chat {
  id: number;
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  profilePhoto?: string | null;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  messages: ChatMessage[];
  lastSeenAt?: string;
  blockedByMe?: boolean;
  blockedMe?: boolean;
}

export interface ProfileUpdateData {
  gender?: string;
  sexualPreference?: string;
  sexual_preference?: string;
  biography?: string;
  age?: number;
  location?: string;
  interests?: string[];
  first_name?: string;
  last_name?: string;
  email?: string;
  latitude?: number | null;
  longitude?: number | null;
}
