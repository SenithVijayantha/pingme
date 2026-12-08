import { memo, useRef, useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  CircleUser,
  ImagePlus,
  Loader2,
  MessageSquare,
  Send,
} from "lucide-react";
import { toast } from "@/components/ui/toast";

import { formatDate, MAX_IMAGE_BYTES, readFileAsDataUrl, cn } from "@/lib/utils";
import { useChat } from "@/contexts/ChatContext";
import { useAuth } from "@/contexts/AuthContext";
import type { Message } from "../types";
import { AvatarViewer } from "./AvatarViewer";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ScrollArea } from "../components/ui/scroll-area";

type MessageRowProps = {
  msg: Message;
  isMine: boolean;
  avatarSrc?: string;
  avatarAlt: string;
};

// Memoized so typing in the composer does not re-render the whole history.
const MessageRow = memo(function MessageRow({
  msg,
  isMine,
  avatarSrc,
  avatarAlt,
}: MessageRowProps) {
  return (
    <div className={cn("flex items-end gap-2", isMine && "flex-row-reverse")}>
      <AvatarViewer src={avatarSrc} alt={avatarAlt}>
        <Avatar size="sm">
          <AvatarImage src={avatarSrc ?? "/avatar-icon.svg"} alt="" />
          <AvatarFallback>
            <CircleUser className="size-3" />
          </AvatarFallback>
        </Avatar>
      </AvatarViewer>

      <div
        className={cn(
          "flex max-w-[75%] flex-col gap-1",
          isMine ? "items-end" : "items-start",
        )}
      >
        <div
          className={cn(
            "rounded-lg px-3 py-2 text-sm break-words",
            isMine
              ? "rounded-br-none bg-primary text-primary-foreground"
              : "rounded-bl-none bg-muted text-foreground",
          )}
        >
          {msg.image ? (
            <img
              src={msg.image}
              alt="Attachment"
              loading="lazy"
              decoding="async"
              className="max-h-64 max-w-full rounded-md object-cover"
            />
          ) : (
            <p className="whitespace-pre-wrap">{msg.text}</p>
          )}
        </div>
        <time className="text-[10px] text-muted-foreground">
          {formatDate(msg.createdAt)}
        </time>
      </div>
    </div>
  );
});

const ChatContainer = () => {
  const { messages, selectedUser, sendMessage, getMessages, before, isUploading } =
    useChat();
  const { authUser, onlineUsers } = useAuth();

  const scrollEnd = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const pendingText = useRef(new Set<string>());
  const selectedUserId = selectedUser?._id;
  const messageTextInput = selectedUserId ? drafts[selectedUserId] ?? "" : "";

  const handleSendMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!selectedUserId || !messageTextInput.trim() || pendingText.current.has(selectedUserId)) return;
    pendingText.current.add(selectedUserId);
    try {
      if (await sendMessage({ text: messageTextInput.trim() })) {
        setDrafts((current) => current[selectedUserId] === messageTextInput
          ? { ...current, [selectedUserId]: "" } : current);
      }
    } finally {
      pendingText.current.delete(selectedUserId);
    }
  };

  const handleSendImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];

    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      toast.add({ type: "error", title: "Choose an image of 3 MiB or smaller" });
      input.value = "";
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.add({ type: "error", title: "Select an image file" });
      input.value = "";
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      await sendMessage({ image: dataUrl });
    } catch {
      toast.add({ type: "error", title: "Failed to read the selected image." });
    } finally {
      input.value = "";
    }
  };

  useEffect(() => {
    if (selectedUserId) {
      void getMessages(selectedUserId);
    }
  }, [selectedUserId, getMessages]);

  const lastMessageId = messages[messages.length - 1]?._id;
  useEffect(() => {
    if (scrollEnd.current) {
      scrollEnd.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [lastMessageId]);

  if (!authUser) return null;

  if (!selectedUser) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <MessageSquare className="size-8 text-muted-foreground" />
        </div>
        <div>
          <p className="font-heading text-lg font-semibold tracking-widest uppercase">
            Ping Me
          </p>
          <p className="text-sm text-muted-foreground">
            Chat with anyone around the world.
          </p>
        </div>
      </div>
    );
  }

  const isSelectedUserOnline = onlineUsers.includes(selectedUser._id);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4">
        <AvatarViewer src={selectedUser.profilePic} alt={selectedUser.fullName}>
          <Avatar className="size-9">
            {selectedUser.profilePic ? (
              <AvatarImage
                src={selectedUser.profilePic}
                alt={selectedUser.fullName}
              />
            ) : null}
            <AvatarFallback>
              <CircleUser className="size-4" />
            </AvatarFallback>
          </Avatar>
        </AvatarViewer>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {selectedUser.fullName}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={cn(
                "size-1.5 rounded-full",
                isSelectedUserOnline
                  ? "bg-emerald-500"
                  : "bg-muted-foreground/40",
              )}
            />
            {isSelectedUserOnline ? "Online" : "Offline"}
          </p>
        </div>
      </header>

      {/* Messages */}
      <ScrollArea className="min-h-0 flex-1 overflow-hidden">
        <div className="flex flex-col gap-4 p-4">
          {before && (
            <Button type="button" variant="ghost" onClick={() => void getMessages(selectedUser._id, before)}>
              Load older messages
            </Button>
          )}
          {messages.map((msg) => {
            const isMine = msg.senderId === authUser._id;

            return (
              <MessageRow
                key={msg._id}
                msg={msg}
                isMine={isMine}
                avatarSrc={
                  isMine ? authUser.profilePic : selectedUser.profilePic
                }
                avatarAlt={isMine ? authUser.fullName : selectedUser.fullName}
              />
            );
          })}
          <div ref={scrollEnd} />
        </div>
      </ScrollArea>

      {/* Composer */}
      <form
        onSubmit={handleSendMessage}
        className="flex shrink-0 items-center gap-2 border-t p-3"
      >
        <Input
          type="text"
          value={messageTextInput}
          onChange={(e) => {
              const text = e.target.value;
              setDrafts((current) => ({ ...current, [selectedUser._id]: text }));
            }}
          placeholder="Type a message..."
          className="flex-1"
          autoComplete="off"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg"
          hidden
          onChange={handleSendImage}
        />

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Attach image"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus />
        </Button>

        <Button
          type="submit"
          size="icon-sm"
          aria-label="Send message"
          disabled={isUploading}
        >
          {isUploading ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </form>
    </div>
  );
};

export default ChatContainer;
