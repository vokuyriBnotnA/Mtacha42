import React, { useState, useRef, useEffect } from 'react';
import type { Chat, ChatMessage } from '../types';
import api from '../services/api';
import { sanitizeInput } from '../utils/validation';
import './Chat.css';

interface ChatProps {
  currentUserId: number;
}

interface ApiChat {
  chat_id: number;
  companion_id: number;
  username: string;
  first_name: string;
  last_name: string;
  profile_photo: string | null;
  last_message: string | null;
  last_message_time: string | null;
  last_seen_at?: string;
  blocked_by_me?: boolean;
  blocked_me?: boolean;
}

interface ApiMessage {
  id: number;
  sender_id: number;
  message: string;
  created_at: string;
}

const Chat: React.FC<ChatProps> = ({ currentUserId }) => {
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileData, setProfileData] = useState<any>(null);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [currentUserCoords, setCurrentUserCoords] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [canSendMessage, setCanSendMessage] = useState(true);
  const mutualLikeTooltip = 'Messaging available only for mutual likes.';

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  const formatDistance = (km: number): string => {
    if (km < 1) return '< 1km';
    if (km < 1000) return `${km}km`;
    return `${Math.round(km / 100) / 10}k km`;
  };

  const formatOnlineStatus = (
    lastSeenAt?: string,
  ): { text: string; isOnline: boolean } => {
    if (!lastSeenAt) return { text: 'Offline', isOnline: false };

    const lastSeen = new Date(lastSeenAt);
    const now = new Date();
    const diffMs = now.getTime() - lastSeen.getTime();
    const diffMinutes = Math.floor(diffMs / 60000);

    if (diffMinutes < 5) {
      return { text: 'Online', isOnline: true };
    }

    if (diffMinutes < 60) {
      return { text: `Last seen ${diffMinutes}m ago`, isOnline: false };
    }

    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
      return { text: `Last seen ${diffHours}h ago`, isOnline: false };
    }

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return { text: `Last seen ${diffDays}d ago`, isOnline: false };
    }

    return {
      text: `Last seen ${lastSeen.toLocaleDateString()}`,
      isOnline: false,
    };
  };

  useEffect(() => {
    fetchChats(true); // Initial load with loading state
    loadCurrentUserProfile();
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);

    // Poll for new chats every 5 seconds
    const chatsInterval = setInterval(() => {
      fetchChats(false); // Silent refresh without loading state
    }, 5000);

    return () => {
      clearInterval(chatsInterval);
      window.removeEventListener('resize', onResize);
    };
  }, [currentUserId]);

  const loadCurrentUserProfile = async () => {
    try {
      const profile = await api.getProfile(currentUserId);
      const lat = (profile as any).latitude;
      const lon = (profile as any).longitude;
      if (lat && lon) {
        setCurrentUserCoords({ lat, lon });
      }
    } catch (error) {
      console.error('Failed to load current user profile:', error);
    }
  };

  // Poll for new messages in selected chat
  useEffect(() => {
    if (!selectedChat) return;

    const messagesInterval = setInterval(() => {
      refreshChatMessages();
    }, 3000);

    return () => {
      clearInterval(messagesInterval);
    };
  }, [selectedChat?.id]);

  const fetchChats = async (showLoading = false) => {
    try {
      if (showLoading) {
        setLoading(true);
      }
      const response = await api.getChats(currentUserId);
      const formattedChats: Chat[] = response.chats.map((chat: ApiChat) => ({
        id: chat.chat_id,
        userId: chat.companion_id,
        username: chat.username,
        firstName: chat.first_name,
        lastName: chat.last_name,
        profilePhoto: chat.profile_photo,
        lastMessage: chat.last_message || 'No messages yet',
        lastMessageTime: chat.last_message_time || new Date().toISOString(),
        unreadCount: 0, // TODO: implement unread messages tracking
        messages: [],
        lastSeenAt: chat.last_seen_at,
        blockedByMe: Boolean(chat.blocked_by_me),
        blockedMe: Boolean(chat.blocked_me),
      }));
      setChats(formattedChats);

      // Only auto-select first chat on initial load
      if (showLoading && formattedChats.length > 0 && !selectedChat) {
        await loadChatMessages(formattedChats[0]);
      }
    } catch (err: any) {
      if (showLoading) {
        setError(err.message || 'Failed to load chats');
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const refreshChatMessages = async () => {
    if (!selectedChat) return;

    try {
      const response = await api.getChatMessages(
        currentUserId,
        selectedChat.id,
      );
      const formattedMessages: ChatMessage[] = response.messages
        .map((msg: ApiMessage) => ({
          id: msg.id,
          senderId: msg.sender_id,
          text: msg.message,
          timestamp: msg.created_at,
        }))
        .reverse();

      // Only update if there are new messages
      if (formattedMessages.length !== selectedChat.messages.length) {
        setSelectedChat({ ...selectedChat, messages: formattedMessages });
      }
    } catch (err: any) {
      // Silently fail to avoid disrupting user experience
      console.error('Failed to refresh messages:', err);
    }
  };

  const loadChatMessages = async (chat: Chat) => {
    try {
      const response = await api.getChatMessages(currentUserId, chat.id);
      const formattedMessages: ChatMessage[] = response.messages
        .map((msg: ApiMessage) => ({
          id: msg.id,
          senderId: msg.sender_id,
          text: msg.message,
          timestamp: msg.created_at,
        }))
        .reverse(); // Reverse to show oldest first

      const updatedChat = { ...chat, messages: formattedMessages };
      setSelectedChat(updatedChat);
      await checkMutualLike(updatedChat);
    } catch (err: any) {
      setError(err.message || 'Failed to load messages');
    }
  };

  const checkMutualLike = async (chat: Chat) => {
    try {
      const [iLike, theyLike] = await Promise.all([
        api.checkLike(currentUserId, chat.userId),
        api.checkLike(chat.userId, currentUserId),
      ]);
      const mutual = iLike.liked && theyLike.liked;
      setCanSendMessage(mutual);
      if (!mutual) {
        setActionError(mutualLikeTooltip);
      } else {
        setActionError('');
      }
    } catch (err: any) {
      console.error('Failed to check mutual like:', err);
      // In doubt, keep current state; avoid blocking erroneously
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [selectedChat?.messages]);

  const formatTime = (timestamp: string): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 0)
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatMessageTime = (timestamp: string): string => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChat) return;
    const isBlocked = selectedChat.blockedByMe || selectedChat.blockedMe;
    if (isBlocked) {
      setActionError(
        selectedChat.blockedByMe
          ? 'You blocked this user. Unblock to send messages.'
          : 'This user has blocked you.',
      );
      return;
    }

    if (!canSendMessage) {
      setActionError(mutualLikeTooltip);
      return;
    }

    if (!newMessage.trim()) return;

    try {
      const sanitizedMessage = sanitizeInput(newMessage.trim());
      const response = await api.sendMessage(
        selectedChat.id,
        currentUserId,
        sanitizedMessage,
      );

      // Add the new message to the chat
      const newMsg: ChatMessage = {
        id: response.messageId,
        senderId: currentUserId,
        text: newMessage,
        timestamp: response.created_at,
      };

      const updatedChat = {
        ...selectedChat,
        messages: [...selectedChat.messages, newMsg],
      };
      setSelectedChat(updatedChat);

      // Update the chat in the list
      setChats(
        chats.map((chat) =>
          chat.id === selectedChat.id
            ? {
                ...chat,
                lastMessage: newMessage,
                lastMessageTime: response.created_at,
              }
            : chat,
        ),
      );

      setNewMessage('');
      scrollToBottom();
    } catch (err: any) {
      if (err.message && err.message.toLowerCase().includes('mutual')) {
        setActionError(mutualLikeTooltip);
        setCanSendMessage(false);
      } else {
        setError(err.message || 'Failed to send message');
      }
    }
  };

  const handleChatSelect = async (chat: Chat) => {
    setActionMessage('');
    setActionError('');
    setActionLoading(false);
    setCanSendMessage(true);
    await loadChatMessages(chat);
  };

  const handleViewProfile = async () => {
    if (!selectedChat) return;

    try {
      const profile = await api.getProfile(selectedChat.userId, currentUserId);
      const lat = (profile as any).latitude;
      const lon = (profile as any).longitude;

      if (lat && lon) {
        try {
          const location = await api.reverseGeocode(lat, lon);
          let distance: number | undefined;
          if (currentUserCoords) {
            distance = calculateDistance(
              currentUserCoords.lat,
              currentUserCoords.lon,
              lat,
              lon,
            );
          }
          setProfileData({
            ...profile,
            city: location.city || profile.city,
            country: location.country || profile.country,
            distance,
          });
        } catch (error) {
          console.error('Geocoding error:', error);
          setProfileData(profile);
        }
      } else {
        setProfileData(profile);
      }

      setCurrentPhotoIndex(0);
      setShowProfileModal(true);
    } catch (err: any) {
      console.error('Failed to load profile:', err);
    }
  };

  const handleBlockUser = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!selectedChat) return;

    setActionMessage('');
    setActionError('');
    setActionLoading(true);

    try {
      await api.blockUser(currentUserId, selectedChat.userId);
      setActionMessage('User blocked successfully.');
      setSelectedChat({ ...selectedChat, blockedByMe: true });
      setChats(
        chats.map((chat) =>
          chat.id === selectedChat.id ? { ...chat, blockedByMe: true } : chat,
        ),
      );
    } catch (err: any) {
      setActionError(err.message || 'Failed to block user');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnblockUser = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!selectedChat) return;

    setActionMessage('');
    setActionError('');
    setActionLoading(true);

    try {
      await api.unblockUser(currentUserId, selectedChat.userId);
      setActionMessage('User unblocked successfully.');
      setSelectedChat({ ...selectedChat, blockedByMe: false });
      setChats(
        chats.map((chat) =>
          chat.id === selectedChat.id ? { ...chat, blockedByMe: false } : chat,
        ),
      );
    } catch (err: any) {
      setActionError(err.message || 'Failed to unblock user');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="chat-container">
        <div className="chat-loading">Loading chats...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="chat-container">
        <div className="chat-error">{error}</div>
      </div>
    );
  }

  const containerClass = `chat-container ${isMobile ? (selectedChat ? 'show-chat' : 'show-list') : ''}`;
  const isChatBlocked = !!(
    selectedChat &&
    (selectedChat.blockedByMe || selectedChat.blockedMe)
  );
  const blockedText = selectedChat?.blockedByMe
    ? 'You blocked this user. Unblock to send messages.'
    : 'This user has blocked you. You cannot send messages.';

  return (
    <div className={containerClass}>
      {/* Левая панель - список чатов */}
      <div className="chat-sidebar">
        <div className="chat-sidebar-header">
          <h2>Messages</h2>
        </div>
        <div className="chat-list">
          {chats.length === 0 ? (
            <div className="chat-empty-list">
              <p>No chats yet. Start matching with people!</p>
            </div>
          ) : (
            chats.map((chat) => (
              <div
                key={chat.id}
                className={`chat-list-item ${selectedChat?.id === chat.id ? 'active' : ''}`}
                onClick={() => handleChatSelect(chat)}
              >
                <div className="chat-list-avatar">
                  {chat.profilePhoto ? (
                    <img
                      src={`http://localhost:3001/uploads/${chat.profilePhoto}`}
                      alt={chat.firstName}
                      onError={(e) => {
                        e.currentTarget.src = '/example_image.jpeg';
                      }}
                    />
                  ) : (
                    <div className="initials-avatar">
                      {chat.firstName[0]}
                      {chat.lastName[0]}
                    </div>
                  )}
                </div>
                <div className="chat-list-content">
                  <div className="chat-list-header">
                    <span className="chat-list-name">
                      {chat.firstName} {chat.lastName}
                    </span>
                    <span className="chat-list-time">
                      {formatTime(chat.lastMessageTime)}
                    </span>
                  </div>
                  <div className="chat-list-message">
                    <span className={chat.unreadCount > 0 ? 'unread' : ''}>
                      {chat.lastMessage}
                    </span>
                    {chat.unreadCount > 0 && (
                      <span className="chat-unread-badge">
                        {chat.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Правая панель - окно чата */}
      <div className="chat-main">
        {selectedChat ? (
          <>
            <div className="chat-header">
              <div
                className="chat-header-main"
                onClick={handleViewProfile}
                style={{ cursor: 'pointer' }}
              >
                {isMobile && (
                  <button
                    className="back-to-list"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedChat(null);
                    }}
                  >
                    ← Chats
                  </button>
                )}
                <div className="chat-header-avatar">
                  {selectedChat.profilePhoto ? (
                    <>
                      <img
                        src={`http://localhost:3001/uploads/${selectedChat.profilePhoto}`}
                        alt={selectedChat.firstName}
                        onError={(e) => {
                          e.currentTarget.src = '/example_image.jpeg';
                        }}
                      />
                      {(() => {
                        const status = formatOnlineStatus(
                          selectedChat.lastSeenAt,
                        );
                        return (
                          <span
                            className={`avatar-status-dot ${status.isOnline ? 'online' : 'offline'}`}
                          ></span>
                        );
                      })()}
                    </>
                  ) : (
                    <div className="initials-avatar">
                      {selectedChat.firstName[0]}
                      {selectedChat.lastName[0]}
                    </div>
                  )}
                </div>
                <div className="chat-header-info">
                  <h3>
                    {selectedChat.firstName} {selectedChat.lastName}
                  </h3>
                  <span className="chat-header-username">
                    @{selectedChat.username}
                  </span>
                  {(() => {
                    const status = formatOnlineStatus(selectedChat.lastSeenAt);
                    return (
                      <span
                        className={`chat-online-status ${status.isOnline ? 'online' : 'offline'}`}
                      >
                        {status.text}
                      </span>
                    );
                  })()}
                </div>
              </div>
              <div className="chat-header-actions">
                <button
                  className="chat-action-button block"
                  onClick={handleBlockUser}
                  disabled={actionLoading}
                >
                  Block
                </button>
                <button
                  className="chat-action-button"
                  onClick={handleUnblockUser}
                  disabled={actionLoading}
                >
                  Unblock
                </button>
              </div>
            </div>

            {(actionMessage || actionError) && (
              <div
                className={`chat-action-alert ${actionError ? 'error' : 'success'}`}
              >
                {actionError || actionMessage}
              </div>
            )}

            {isChatBlocked && (
              <div className="chat-blocked-banner">{blockedText}</div>
            )}

            <div className="chat-messages">
              {selectedChat.messages.length === 0 ? (
                <div className="chat-empty-messages">
                  <p>No messages yet. Start the conversation!</p>
                </div>
              ) : (
                selectedChat.messages.map((message) => (
                  <div
                    key={message.id}
                    className={`message ${message.senderId === currentUserId ? 'own' : 'other'}`}
                  >
                    <div className="message-bubble">
                      <p>{message.text}</p>
                      <span className="message-time">
                        {formatMessageTime(message.timestamp)}
                      </span>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="chat-input" onSubmit={handleSendMessage}>
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                disabled={isChatBlocked}
                aria-disabled={isChatBlocked}
                placeholder={isChatBlocked ? blockedText : 'Type a message...'}
              />
              <button
                type="submit"
                disabled={
                  !newMessage.trim() || isChatBlocked || !canSendMessage
                }
                title={!canSendMessage ? mutualLikeTooltip : undefined}
              >
                Send
              </button>
            </form>
          </>
        ) : (
          <div className="chat-empty">
            <p>Select a chat to start messaging</p>
          </div>
        )}
      </div>

      {/* Profile Modal */}
      {showProfileModal && profileData && (
        <div
          className="profile-modal-overlay"
          onClick={() => setShowProfileModal(false)}
        >
          <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close"
              onClick={() => setShowProfileModal(false)}
            >
              ✕
            </button>

            <div className="modal-image">
              <img
                src={
                  profileData.photos?.[currentPhotoIndex]?.filename
                    ? `http://localhost:3001/uploads/${profileData.photos[currentPhotoIndex].filename}`
                    : '/example_image.jpeg'
                }
                alt={profileData.first_name}
              />
              {profileData.photos && profileData.photos.length > 1 && (
                <>
                  <button
                    className="photo-nav photo-prev"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentPhotoIndex((prev) =>
                        prev === 0 ? profileData.photos.length - 1 : prev - 1,
                      );
                    }}
                  >
                    ‹
                  </button>
                  <button
                    className="photo-nav photo-next"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentPhotoIndex((prev) =>
                        prev === profileData.photos.length - 1 ? 0 : prev + 1,
                      );
                    }}
                  >
                    ›
                  </button>
                  <div className="photo-indicators">
                    {profileData.photos.map((_: any, idx: number) => (
                      <span
                        key={idx}
                        className={`photo-indicator ${idx === currentPhotoIndex ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setCurrentPhotoIndex(idx);
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="modal-content">
              <h2>
                {profileData.first_name} {profileData.last_name}
              </h2>
              <div className="modal-info">
                {(() => {
                  const status = formatOnlineStatus(profileData.last_seen_at);
                  return (
                    <p className="online-status">
                      <span
                        className={`status-indicator ${status.isOnline ? 'online' : 'offline'}`}
                      ></span>
                      {status.text}
                    </p>
                  );
                })()}
                {profileData.age && (
                  <p>
                    <strong>Age:</strong> {profileData.age}
                  </p>
                )}
                {profileData.gender && (
                  <p>
                    <strong>Gender:</strong> {profileData.gender}
                  </p>
                )}
                {profileData.city ||
                profileData.country ||
                (profileData as any)?.latitude ? (
                  <p>
                    <strong>Location:</strong>{' '}
                    {profileData.city || 'Loading...'}
                    {profileData.city && profileData.country && ', '}
                    {profileData.country || ''}
                    {(profileData as any)?.distance !== undefined && (
                      <span>
                        {' '}
                        ({formatDistance((profileData as any).distance)})
                      </span>
                    )}
                  </p>
                ) : null}
                <p>
                  <strong>Fame Rating:</strong> ⭐{' '}
                  {profileData.fame_rating || 0}
                </p>
              </div>

              {profileData.biography && (
                <div className="modal-bio">
                  <h3>About</h3>
                  <p>{profileData.biography}</p>
                </div>
              )}

              {profileData.interests && profileData.interests.length > 0 && (
                <div className="modal-interests">
                  <h3>Interests</h3>
                  <div className="interests-tags">
                    {profileData.interests.map(
                      (interest: string, idx: number) => (
                        <span key={idx} className="interest-tag">
                          {interest}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Chat;
