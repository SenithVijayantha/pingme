"use client";

import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toast";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ChatProvider } from "@/contexts/ChatContext";
import { ThemeProvider } from "@/components/theme-provider";

function SessionChat({ children }: { children: ReactNode }) {
  const { authUser } = useAuth();
  return <ChatProvider key={authUser?._id ?? "guest"}>{children}</ChatProvider>;
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ThemeProvider defaultTheme="dark">
        <div className="min-h-screen bg-background text-foreground">
          <Toaster />
          <SessionChat>{children}</SessionChat>
        </div>
      </ThemeProvider>
    </AuthProvider>
  );
}
