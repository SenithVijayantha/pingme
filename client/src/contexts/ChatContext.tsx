"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { toast } from "@/components/ui/toast";

import { useAuth } from "./AuthContext";
import type { Message, UnseenMessages, User } from "@/types";

export interface ChatContextValue {
  messages: Message[];
  users: User[];
  selectedUser: User | null;
  getUsers: () => Promise<void>;
  sendMessage: (messageData: {
    text?: string;
    image?: string;
  }) => Promise<boolean>;
  before: string | null;
  getMessages: (userId: string, before?: string) => Promise<void>;
  setSelectedUser: Dispatch<SetStateAction<User | null>>;
  unseenMessages: UnseenMessages;
  setUnseenMessages: Dispatch<SetStateAction<UnseenMessages>>;
  isUploading: boolean;
}

export const ChatContext = createContext<ChatContextValue | null>(null);

export const ChatProvider = ({ children }: { children: ReactNode }) => {
  const [cursors, setCursors] = useState<Record<string, string | null>>({});
  const latestLoaded = useRef(new Map<string, string>());
  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [unseenMessages, setUnseenMessages] = useState<UnseenMessages>({});
  const [isUploading, setIsUploading] = useState(false);

  const { socket, axios } = useAuth();

  const messages = selectedUser ? threads[selectedUser._id] ?? [] : [];

  const mergeMessages = useCallback((peer: string, incoming: Message[]) => {
    setThreads((previous) => {
      const byId = new Map((previous[peer] ?? []).map((message) => [message._id, message]));
      for (const message of incoming) {
        const seen = message.seen || Boolean(byId.get(message._id)?.seen);
        byId.set(message._id, { ...message, seen });
      }
      const ordered = [...byId.values()].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a._id.localeCompare(b._id));
      return { ...previous, [peer]: ordered };
    });
  }, []);

  //   get all users for sidebar
  const getUsers = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/messages/users");
      if (data.success) {
        setUsers(data.users);
        setUnseenMessages(data.unseenMessages);
      }
    } catch (error) {
      console.error(error);
      toast.add({ type: "error", title: "Failed to load users." });
    }
  }, [axios]);

  //   get messages for selected users
  const getMessages = useCallback(
    async (userId: string, before?: string) => {
      const previousLatest = latestLoaded.current.get(userId);
      let cursor = before;
      let newest: string | undefined;
      try {
        do {
          const { data } = await axios.get(`/api/messages/${userId}`, { params: { before: cursor } });
          const page: Message[] = data.messages;
          if (!newest) newest = page[page.length - 1]?._id;
          mergeMessages(userId, page);
          setUnseenMessages((counts) => ({ ...counts, [userId]: data.remainingUnread }));
          cursor = data.nextCursor ?? undefined;
          // On reconnect, bridge missed pages until reaching the last loaded message.
          if (before || !previousLatest || page.some((message) => message._id === previousLatest)) break;
        } while (cursor);
        if (!before && newest) latestLoaded.current.set(userId, newest);
        const next = cursor ?? null;
        setCursors((current) => {
          if (before ? current[userId] !== before : userId in current) return current;
          return { ...current, [userId]: next };
        });
      } catch (error) {
        console.error(error);
        toast.add({ type: "error", title: "Failed to load messages." });
      }
    },
    [axios, mergeMessages],
  );

  useEffect(() => {
    if (!socket) return;
    const refresh = async () => {
      if (selectedUser) await getMessages(selectedUser._id);
      await getUsers();
    };
    const onConnect = () => { void refresh(); };
    socket.on("connect", onConnect);
    return () => { socket.off("connect", onConnect); };
  }, [socket, selectedUser, getMessages, getUsers]);

  //   send messages to selected user
  const sendMessage = async (messageData: {
    text?: string;
    image?: string;
  }) => {
    if (!selectedUser) return false;

    if (messageData.image) {
      setIsUploading(true);
    }
    try {
      const { data } = await axios.post(
        `/api/messages/send/${selectedUser._id}`,
        messageData,
      );
      if (data.success) {
        mergeMessages(selectedUser._id, [data.newMessage]);
        return true;
      } else {
        toast.add({ type: "error", title: "Failed to send the message" });
      }
    } catch (error) {
      console.error(error);
      toast.add({ type: "error", title: "Failed to send the message" });
    } finally {
      if (messageData.image) setIsUploading(false);
    }
    return false;
  };

  // Listens for incoming messages via socket.
  // If the message is from the selected user, mark it as seen and add it to the chat.
  // Otherwise, increment the unseen message count for that sender.
  useEffect(() => {
    if (!socket) return;

    const onMessage = (newMessage: Message) => {
      if (selectedUser && newMessage.senderId === selectedUser._id) {
        mergeMessages(newMessage.senderId, [newMessage]);
        void axios.put(`/api/messages/mark/${newMessage._id}`)
          .then(() => mergeMessages(newMessage.senderId, [{ ...newMessage, seen: true }]))
          .catch(() => toast.add({ type: "error", title: "Could not mark the message as read" }));
      } else {
        setUnseenMessages((prev) => ({
          ...prev,
          [newMessage.senderId]: (prev[newMessage.senderId] || 0) + 1,
        }));
      }
    };
    socket.on("newMessage", onMessage);
    return () => {
      socket.off("newMessage", onMessage);
    };
  }, [socket, selectedUser, axios, mergeMessages]);

  const value: ChatContextValue = {
    messages,
    users,
    selectedUser,
    getUsers,
    sendMessage,
    getMessages,
    before: selectedUser ? cursors[selectedUser._id] ?? null : null,
    setSelectedUser,
    unseenMessages,
    setUnseenMessages,
    isUploading,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

export const useChat = (): ChatContextValue => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChat must be used within a ChatProvider");
  }
  return context;
};
