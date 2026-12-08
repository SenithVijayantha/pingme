"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import axios, { type AxiosInstance } from "axios";
import { toast } from "@/components/ui/toast";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";

import type { AuthState, ProfileUpdate, User, UserCredentials } from "@/types";

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
const api = axios.create({ baseURL: backendUrl, withCredentials: true });

export interface AuthContextValue {
  axios: AxiosInstance;
  authUser: User | null;
  onlineUsers: string[];
  socket: Socket | null;
  login: (state: AuthState, credentials: UserCredentials) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (body: ProfileUpdate) => Promise<boolean>;
  loading: boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong";

function createSessionSocket() {
  return io(backendUrl, {
    withCredentials: true,
    autoConnect: false,
    transports: ["websocket", "polling"],
    tryAllTransports: true,
  });
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const interceptor = api.interceptors.response.use(undefined, (error) => {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        setAuthUser(null);
        setOnlineUsers([]);
        setSocket(null);
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptor);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function restoreSession() {
      try {
        const { data } = await api.get("/api/auth/check", {
          signal: controller.signal,
        });
        if (data.success && !controller.signal.aborted) {
          setAuthUser(data.user);
          setSocket(createSessionSocket());
        }
      } catch (error) {
        const guest = axios.isAxiosError(error) && error.response?.status === 401;
        if (!controller.signal.aborted && !guest) {
          toast.add({ type: "error", title: getErrorMessage(error) });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void restoreSession();
    return () => controller.abort();
  }, []);

  //   handle user authentication and socket connection
  const login = async (state: AuthState, credentials: UserCredentials) => {
    try {
      const { data } = await api.post(`/api/auth/${state}`, credentials);
      if (data.success) {
        setAuthUser(data.userData);
        setSocket(createSessionSocket());
        toast.add({ type: "success", title: data.message });
      } else {
        toast.add({ type: "error", title: data.message });
      }
    } catch (error) {
      toast.add({ type: "error", title: getErrorMessage(error) });
    }
  };

  //   handle user log out and socket disconnection
  const logout = async () => {
    const { data } = await api.post("/api/auth/logout");

    if (data.success) {
      setAuthUser(null);
      setOnlineUsers([]);
      setSocket(null);
      toast.add({ type: "success", title: data.message });
    }
  };

  //   handle user profile updates
  const updateProfile = async (body: ProfileUpdate) => {
    try {
      const { data } = await api.put("/api/auth/update-profile", body);
      if (data.success) {
        setAuthUser(data.user);
        toast.add({ type: "success", title: data.message });
        return true;
      }
    } catch {
      toast.add({ type: "error", title: "We couldn't update your profile. Please try again." });
    }
    return false;
  };

  useEffect(() => {
    if (!socket) return;
    const disconnect = () => {
      socket.disconnect();
    };
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) socket.connect();
    };
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", resume);
    const expire = () => {
      setAuthUser(null);
      setOnlineUsers([]);
      setSocket(null);
    };
    const onConnectionError = (error: Error) => {
      if (error.message === "Unauthorized") expire();
    };
    socket.on("sessionExpired", expire);
    socket.on("connect_error", onConnectionError);
    socket.on("getOnlineUsers", setOnlineUsers);
    socket.connect();
    return () => {
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", resume);
      socket.off("connect_error", onConnectionError);
      socket.off("sessionExpired", expire);
      socket.off("getOnlineUsers", setOnlineUsers);
      socket.disconnect();
    };
  }, [socket]);

  const value: AuthContextValue = {
    axios: api,
    authUser,
    onlineUsers,
    socket,
    login,
    logout,
    updateProfile,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
