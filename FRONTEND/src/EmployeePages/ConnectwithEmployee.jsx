import React, { useState, useEffect, useContext, useRef, useCallback, useMemo } from "react";
import { AuthContext } from "../context/AuthContext";
import api, { getEmployees } from "../api";
import { motion, AnimatePresence } from "framer-motion";
import EmojiPicker from 'emoji-picker-react';
import toast, { Toaster } from 'react-hot-toast';
import { io } from 'socket.io-client';
import {
  FaSearch, FaUsers, FaPaperPlane, FaSmile, FaSpinner,
  FaEllipsisV, FaRegEdit, FaTimes, FaComments,
  FaEllipsisH, FaCheckDouble, FaCheck,
  FaCommentDots, FaPen, FaTrash, FaArrowLeft,
  FaPaperclip, FaPlus, FaFileAlt, FaFilePdf, FaDownload,
  FaImage, FaUserFriends, FaCircle, FaUserPlus, FaEraser, FaSignOutAlt,
  FaVideo, FaMicrophone, FaMusic, FaPlay, FaPause,
  FaFileWord, FaFileExcel, FaFilePowerpoint, FaFileCode, FaFileArchive, FaArchive,
  FaReply, FaCopy, FaShareSquare, FaThumbtack, FaAngleDoubleRight, FaInfoCircle,
  FaChevronUp, FaChevronDown
} from "react-icons/fa";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.MODE === "production"
    ? import.meta.env.VITE_API_URL_PRODUCTION
    : import.meta.env.VITE_API_URL_DEVELOPMENT) ||
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000";

const POLL_INTERVAL = 3000;

const sameId = (a, b) => !!a && !!b && a.toString() === b.toString();

const formatFileSize = (bytes) => {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

const formatAudioTime = (secs) => {
  if (!secs || isNaN(secs) || !isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
};

const isVoiceNoteAttachment = (att) => {
  if (!att) return false;
  const name = (att.fileName || "").toLowerCase();
  return name.startsWith("voice_note") || att.fileType === "voice_note" || att.isVoiceNote === true;
};

const isAudioAttachment = (att) => {
  if (!att) return false;
  if (isVoiceNoteAttachment(att)) return true;
  if (att.fileType === "audio") return true;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["mp3", "wav", "m4a", "aac", "ogg", "weba"].includes(ext);
};

const isVideoAttachment = (att) => {
  if (!att) return false;
  if (isAudioAttachment(att)) return false; // Audio or voice notes are NEVER video
  if (att.fileType === "video") return true;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["mp4", "webm", "mov", "mkv", "avi"].includes(ext);
};

const isImageAttachment = (att) => {
  if (!att) return false;
  if (att.fileType === "image") return true;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext);
};

const isArchiveAttachment = (att) => {
  if (!att) return false;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["zip", "rar", "7z", "tar", "gz"].includes(ext);
};

const isPresentationAttachment = (att) => {
  if (!att) return false;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["ppt", "pptx", "odp"].includes(ext);
};

const isCodeOrDataAttachment = (att) => {
  if (!att) return false;
  const ext = (att.fileName || att.url || "").split("?")[0].split(".").pop().toLowerCase();
  return ["json", "xml", "csv", "log", "md", "sql", "yaml", "yml"].includes(ext);
};

const getFileIconConfig = (att) => {
  const ext = (att?.fileName || att?.url || "").split("?")[0].split(".").pop().toLowerCase();

  // 1. Compressed Archives
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) {
    return {
      icon: <FaFileArchive size={16} />,
      bg: "bg-amber-500",
      tag: ext.toUpperCase(),
      tagBg: "bg-amber-100 text-amber-800",
    };
  }
  // 2. Presentations
  if (["ppt", "pptx", "odp"].includes(ext)) {
    return {
      icon: <FaFilePowerpoint size={16} />,
      bg: "bg-orange-600",
      tag: ext.toUpperCase(),
      tagBg: "bg-orange-100 text-orange-800",
    };
  }
  // 3. Code, Logs & Data
  if (["json", "xml", "csv", "log", "md", "sql", "yaml", "yml"].includes(ext)) {
    return {
      icon: <FaFileCode size={16} />,
      bg: "bg-indigo-600",
      tag: ext.toUpperCase(),
      tagBg: "bg-indigo-100 text-indigo-800",
    };
  }
  // 4. Spreadsheets
  if (["xls", "xlsx", "ods"].includes(ext)) {
    return {
      icon: <FaFileExcel size={16} />,
      bg: "bg-emerald-600",
      tag: ext.toUpperCase(),
      tagBg: "bg-emerald-100 text-emerald-800",
    };
  }
  // 5. PDF
  if (ext === "pdf") {
    return {
      icon: <FaFilePdf size={16} />,
      bg: "bg-rose-500",
      tag: "PDF",
      tagBg: "bg-rose-100 text-rose-800",
    };
  }
  // 6. Word & Rich Text
  if (["doc", "docx", "rtf", "odt", "txt"].includes(ext)) {
    return {
      icon: <FaFileWord size={16} />,
      bg: "bg-blue-600",
      tag: ext.toUpperCase(),
      tagBg: "bg-blue-100 text-blue-800",
    };
  }
  // Default fallback
  return {
    icon: <FaFileAlt size={16} />,
    bg: "bg-slate-500",
    tag: ext ? ext.toUpperCase() : "FILE",
    tagBg: "bg-slate-100 text-slate-800",
  };
};

const getAttachmentLabel = (attachments) => {
  if (!attachments || !attachments.length) return "";
  const first = attachments[0];
  if (isVideoAttachment(first)) return "🎬 Video";
  if (isAudioAttachment(first)) return "🎵 Audio";
  if (isImageAttachment(first)) return "🖼️ Photo";
  if (isArchiveAttachment(first)) return "📦 Archive";
  if (isPresentationAttachment(first)) return "📊 Presentation";
  if (isCodeOrDataAttachment(first)) return "💻 Code / Data";
  return "📎 Document";
};

// ── Voice Note / Audio Waveform Player Component ─────────────────────────────
const VoiceNotePlayer = ({ att, isMe, onDownload, isDownloading }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const initialDuration = att.duration && isFinite(att.duration) && att.duration > 0 ? att.duration : 0;
  const [duration, setDuration] = useState(initialDuration);
  const audioRef = useRef(null);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => console.error("Voice note play error:", err));
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const cur = audioRef.current.currentTime || 0;
      setCurrentTime(cur);
      const d = audioRef.current.duration;
      if (isFinite(d) && !isNaN(d) && d > 0) {
        setDuration(d);
      } else if (cur > duration) {
        setDuration(cur);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const d = audioRef.current.duration;
      if (isFinite(d) && !isNaN(d) && d > 0) {
        setDuration(d);
      } else if (d === Infinity) {
        // Fast-forward seek trick for Chrome WebM streaming infinite duration
        audioRef.current.currentTime = 1e101;
        audioRef.current.ontimeupdate = () => {
          if (audioRef.current) {
            audioRef.current.ontimeupdate = null;
            audioRef.current.currentTime = 0;
            const updatedD = audioRef.current.duration;
            if (isFinite(updatedD) && !isNaN(updatedD)) {
              setDuration(updatedD);
            }
          }
        };
      }
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleSeek = (e) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const fraction = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = fraction * duration;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const progress = duration > 0 ? currentTime / duration : 0;
  const waveformBars = [35, 55, 80, 45, 95, 70, 40, 85, 100, 65, 45, 75, 90, 55, 35, 65, 85, 90, 60, 45, 75, 50, 35, 55];

  return (
    <div
      className={`p-3 rounded-2xl ${
        isMe
          ? "bg-white/15 text-white"
          : "bg-white text-slate-800 border border-slate-200/90 shadow-xs"
      } min-w-[260px] max-w-sm select-none`}
    >
      <audio
        ref={audioRef}
        src={att.url}
        preload="metadata"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        className="hidden"
      />

      <div className="flex items-center gap-3">
        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 shadow-sm cursor-pointer ${
            isMe
              ? "bg-[#334155] text-white hover:bg-slate-800"
              : "bg-[#E2E8F0] text-[#334155] hover:bg-slate-300"
          }`}
          title={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? (
            <FaPause size={12} />
          ) : (
            <FaPlay size={12} className="ml-0.5" />
          )}
        </button>

        {/* Audio Waveform Scrubber */}
        <div
          onClick={handleSeek}
          className="flex-1 flex items-center gap-[3px] h-8 cursor-pointer py-1"
          title="Click to seek"
        >
          {waveformBars.map((heightPct, idx) => {
            const barFraction = idx / waveformBars.length;
            const isPlayed = barFraction <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full min-w-[2px] transition-colors ${
                  isPlayed
                    ? "bg-[#334155]"
                    : isMe
                    ? "bg-[#334155]/30"
                    : "bg-slate-200"
                }`}
              />
            );
          })}
        </div>

        {/* Download Icon on the side */}
        <button
          type="button"
          onClick={onDownload}
          disabled={isDownloading}
          className={`p-2 rounded-xl transition-colors cursor-pointer flex-shrink-0 ${
            isMe
              ? "text-[#334155] hover:text-slate-900 hover:bg-slate-300/60"
              : "text-slate-400 hover:text-[#334155] hover:bg-slate-100"
          }`}
          title="Download audio"
        >
          {isDownloading ? (
            <FaSpinner size={13} className="animate-spin" />
          ) : (
            <FaDownload size={13} />
          )}
        </button>
      </div>

      {/* Bottom Row: Length & File Size side-by-side */}
      <div className="flex items-center justify-between text-[11px] mt-1.5 px-0.5">
        <span className={`font-medium ${isMe ? "text-[#334155]/85" : "text-slate-500"}`}>
          {duration > 0 && isFinite(duration)
            ? `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`
            : formatAudioTime(currentTime)}
          {att.fileSize > 0 && ` • ${formatFileSize(att.fileSize)}`}
        </span>
      </div>
    </div>
  );
};

const formatTimeWithAmPm = (timestamp) => {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "";
  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${hours}:${minutes} ${ampm}`;
};

const getInitials = (userOrName, fallback = "?") => {
  let name = "";
  if (typeof userOrName === "string") {
    name = userOrName;
  } else if (userOrName && typeof userOrName === "object") {
    name = userOrName.name || userOrName.employeeName || userOrName.firstName || userOrName.userName || "";
    if (!name && userOrName.employeeId) {
      name = userOrName.employeeId;
    }
  }
  if (!name || typeof name !== "string") return fallback;
  // Strip zero-width characters, non-breaking spaces, BOM, and leading/trailing whitespace
  const cleaned = name.replace(/[\u200B-\u200D\uFEFF\u00A0\r\n\t]/g, "").trim();
  if (!cleaned) return fallback;
  // Match first alphanumeric character
  const match = cleaned.match(/[a-zA-Z0-9]/);
  return match ? match[0].toUpperCase() : (cleaned.charAt(0)?.toUpperCase() || fallback);
};

// Uniform initial-based avatars in ChatHub so all contacts/headers share the same clean look
// without altering database profileImageUrl records used by Portfolio/Profile pages.
const getAvatarImage = () => null;

const getEmployeeRole = (emp) => {
  if (!emp) return "Employee";
  if (emp.positionName && emp.positionName.trim().toLowerCase() !== "employee") return emp.positionName.trim();
  if (emp.currentRole && emp.currentRole.trim().toLowerCase() !== "employee") return emp.currentRole.trim();
  const currExp =
    emp.experienceDetails?.find((e) => e.lastWorkingDate === "Present" || !e.lastWorkingDate) ||
    (Array.isArray(emp.experienceDetails) && emp.experienceDetails.length > 0 ? emp.experienceDetails[emp.experienceDetails.length - 1] : null);
  if (currExp?.role && currExp.role.trim().toLowerCase() !== "employee") return currExp.role.trim();
  if (emp.designation && emp.designation.trim().toLowerCase() !== "employee") return emp.designation.trim();
  return emp.positionName || emp.currentRole || currExp?.role || (emp.role && emp.role !== "employee" ? emp.role : "Employee");
};

const getEmployeeDept = (emp) => {
  if (!emp) return "General";
  if (emp.department && emp.department.trim().toLowerCase() !== "general") return emp.department.trim();
  if (emp.currentDepartment && emp.currentDepartment.trim().toLowerCase() !== "general") return emp.currentDepartment.trim();
  const currExp =
    emp.experienceDetails?.find((e) => e.lastWorkingDate === "Present" || !e.lastWorkingDate) ||
    (Array.isArray(emp.experienceDetails) && emp.experienceDetails.length > 0 ? emp.experienceDetails[emp.experienceDetails.length - 1] : null);
  if (currExp?.department && currExp.department.trim().toLowerCase() !== "general") return currExp.department.trim();
  return emp.department || emp.currentDepartment || currExp?.department || "General";
};

const formatLastSeen = (timestamp) => {
  if (!timestamp) return "Last seen recently";
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return "Last seen recently";
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return "Last seen just now";

  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = formatTimeWithAmPm(date);

  if (isToday) return `Last seen today at ${timeStr}`;
  if (isYesterday) return `Last seen yesterday at ${timeStr}`;
  return `Last seen on ${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${timeStr}`;
};

const formatSystemActionText = (item, myId, myNameRaw) => {
  if (!item) return "";
  const rawText = typeof item === "string" ? item : (item.message || item.text || "");
  if (!rawText) return "";

  const myIdStr = myId ? myId.toString() : "";
  let myName = (myNameRaw || "").trim().toLowerCase();
  if (!myName) {
    try {
      const rawU = sessionStorage.getItem("hrmsUser");
      if (rawU) {
        const parsed = JSON.parse(rawU);
        myName = (parsed.name || parsed.fullName || "").trim().toLowerCase();
      }
    } catch (_) {}
  }

  // Explicit performer metadata if available
  const explicitPerformerId = item.performer?.userId?.toString() || item.performerId?.toString();
  const explicitPerformerName = item.performer?.name || item.performerName || "";
  const targetUsers = Array.isArray(item.targetUsers) ? item.targetUsers : [];

  // Match "X added Y to the group" or "X added Y"
  const addMatch = rawText.match(/^(.+?)\s+added\s+(.+?)(?:\s+to the group)?$/i);
  if (addMatch) {
    const rawAdder = addMatch[1].trim();
    const adderName = rawAdder || explicitPerformerName;
    const parsedAdded = targetUsers.length > 0 ? targetUsers.map(u => u.name || "Member").join(", ") : addMatch[2].trim();

    const adderLower = adderName.toLowerCase();
    const isAdder = adderLower === "you" || (myName && adderLower === myName) || (
      explicitPerformerId && myIdStr && explicitPerformerId === myIdStr && (adderLower === "you" || !rawAdder || (myName && adderLower === myName))
    );

    const isAdded = targetUsers.some(u => (u.userId && u.userId.toString() === myIdStr) || (u.name && u.name.trim().toLowerCase() === myName)) ||
                    (myName && parsedAdded.toLowerCase().split(", ").some(n => n.trim().toLowerCase() === myName)) ||
                    parsedAdded.toLowerCase() === "you";

    if (isAdder) {
      return `You added ${parsedAdded} to the group`;
    }
    if (isAdded) {
      return `You were added by ${adderName} to the group`;
    }
    return `${adderName} added ${parsedAdded} to the group`;
  }

  // Match "X left the group"
  const leaveMatch = rawText.match(/^(.+?)\s+left the group$/i);
  if (leaveMatch) {
    const parsedLeaver = leaveMatch[1].trim();
    const leaverLower = parsedLeaver.toLowerCase();

    // Check if the leaver is ME:
    // 1. Text literally says "You"
    // 2. Parsed leaver text matches my name
    // 3. Explicit performer ID matches my ID AND the parsed leaver text does NOT name someone else
    const isDirectMatch = leaverLower === "you" || (myName && leaverLower === myName);
    const isPerformerMatch = explicitPerformerId && myIdStr && explicitPerformerId === myIdStr && (
      leaverLower === "you" || leaverLower === "a member" || (myName && leaverLower === myName)
    );

    if (isDirectMatch || isPerformerMatch) {
      return "You left the group";
    }
    return `${parsedLeaver} left the group`;
  }

  return rawText;
};

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉"];

const ConnectWithEmployee = () => {
  const { user } = useContext(AuthContext);
  const currentUserId = user?.actualId || user?._id || user?.id;

  // ── Navigation & Tabs ────────────────────────────────────────────────────
  const [chatMode, setChatMode] = useState("direct"); // "direct" | "groups"
  const [activeTab, setActiveTab] = useState("all"); // "all" | "management" | "colleagues"

  // ── Contacts & Direct Chats ──────────────────────────────────────────────
  const [contacts, setContacts] = useState([]);
  const [chatList, setChatList] = useState([]);
  const [selectedChatUser, setSelectedChatUser] = useState(null);

  // ── Groups (Teams Style) ─────────────────────────────────────────────────
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDescription, setNewGroupDescription] = useState("");
  const [newGroupMemberIds, setNewGroupMemberIds] = useState(new Set());
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupSearchTerm, setGroupSearchTerm] = useState("");

  // ── Header Menu & Info Modals ────────────────────────────────────────────
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);
  const [isGroupInfoModalOpen, setIsGroupInfoModalOpen] = useState(false);
  const [isDirectProfileModalOpen, setIsDirectProfileModalOpen] = useState(false);
  const [deleteTargetMsgs, setDeleteTargetMsgs] = useState([]);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [addMemberIds, setAddMemberIds] = useState(new Set());
  const [addingMembers, setAddingMembers] = useState(false);
  const [addMemberSearchTerm, setAddMemberSearchTerm] = useState("");
  const headerMenuRef = useRef(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState(null);
  const reactionPickerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setIsHeaderMenuOpen(false);
      }
    };
    if (isHeaderMenuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isHeaderMenuOpen]);

  useEffect(() => {
    const handleReactionOutside = (e) => {
      if (reactionPickerRef.current && !reactionPickerRef.current.contains(e.target)) {
        setReactionPickerMsgId(null);
      }
    };
    const handleReactionEsc = (e) => {
      if (e.key === "Escape") setReactionPickerMsgId(null);
    };
    if (reactionPickerMsgId) {
      document.addEventListener("mousedown", handleReactionOutside);
      document.addEventListener("keydown", handleReactionEsc);
    }
    return () => {
      document.removeEventListener("mousedown", handleReactionOutside);
      document.removeEventListener("keydown", handleReactionEsc);
    };
  }, [reactionPickerMsgId]);

  // ── Presence & Typing ────────────────────────────────────────────────────
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [groupTypingUsers, setGroupTypingUsers] = useState({}); // groupId -> { userId: userName }

  // ── Active Chat State ────────────────────────────────────────────────────
  const [directMessages, setDirectMessages] = useState([]);
  const [directMsgText, setDirectMsgText] = useState("");
  const [directSearchTerm, setDirectSearchTerm] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [replyToMsg, setReplyToMsg] = useState(null);
  const [forwardTargetMsgs, setForwardTargetMsgs] = useState([]);
  const [forwardSearchTerm, setForwardSearchTerm] = useState("");
  const [forwardingTargets, setForwardingTargets] = useState(new Set());
  const [isForwarding, setIsForwarding] = useState(false);
  const [isSharingMessages, setIsSharingMessages] = useState(false);
  const [isInChatSearchOpen, setIsInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState("");
  const [inChatMatchIdx, setInChatMatchIdx] = useState(0);
  const [selectionAction, setSelectionAction] = useState(null);
  const [selectedMsgIds, setSelectedMsgIds] = useState(new Set());
  const [pinTargetMsg, setPinTargetMsg] = useState(null);
  const [pinDuration, setPinDuration] = useState("7d");
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [infoTargetMsg, setInfoTargetMsg] = useState(null);
  const [messageInfoData, setMessageInfoData] = useState(null);
  const [isLoadingMessageInfo, setIsLoadingMessageInfo] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [isListLoading, setIsListLoading] = useState(true);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [isSwitchingUser, setIsSwitchingUser] = useState(false);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Live ticking clock to re-render relative timestamps in real time
  const [, setClockTick] = useState(Date.now());

  useEffect(() => {
    const clockInterval = setInterval(() => {
      setClockTick(Date.now());
    }, 20000); // ticks every 20 seconds
    return () => clearInterval(clockInterval);
  }, []);

  // ── File Attachments ─────────────────────────────────────────────────────
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [downloadingAttachmentKey, setDownloadingAttachmentKey] = useState(null);
  const fileInputRef = useRef(null);

  // ── Voice Recording State ────────────────────────────────────────────────
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isUploadingVoice, setIsUploadingVoice] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const audioStreamRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // ── Refs ─────────────────────────────────────────────────────────────────
  const directChatEndRef = useRef(null);
  const chatContainerRef = useRef(null);
  const sidebarContainerRef = useRef(null);
  const messageInputRef = useRef(null);
  const inChatSearchInputRef = useRef(null);
  const highlightTimerRef = useRef(null);
  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const remoteTypingTimersRef = useRef({});
  const selectedChatUserRef = useRef(null);
  const selectedGroupRef = useRef(null);
  const currentUserIdRef = useRef(null);
  const directMessagesRef = useRef([]);
  const chatListRef = useRef([]);
  const groupsRef = useRef([]);
  const pollTimerRef = useRef(null);
  const isSendingRef = useRef(false);

  useEffect(() => { selectedChatUserRef.current = selectedChatUser; }, [selectedChatUser]);
  useEffect(() => { selectedGroupRef.current = selectedGroup; }, [selectedGroup]);
  useEffect(() => { currentUserIdRef.current = currentUserId; }, [currentUserId]);
  useEffect(() => { directMessagesRef.current = directMessages; }, [directMessages]);
  useEffect(() => { chatListRef.current = chatList; }, [chatList]);
  useEffect(() => { groupsRef.current = groups; }, [groups]);
  useEffect(() => { isSendingRef.current = sendingMessage; }, [sendingMessage]);

  // ── Sound Notification ───────────────────────────────────────────────────
  const playNotificationSound = useCallback(() => {
    try {
      const a = new Audio("/notification.mp3");
      a.volume = 0.5;
      a.play().catch(() => {});
    } catch (_) {}
  }, []);

  // ─────────────────────────────────────────────────────────────────────────
  // SILENT BACKGROUND POLL
  // ─────────────────────────────────────────────────────────────────────────
  const silentPollMessages = useCallback(async () => {
    if (isSendingRef.current) return;

    const mergePolledMessages = (prev, fresh) => {
      const freshById = new Map();
      fresh.forEach((f) => {
        const fid = f._id?.toString();
        if (fid) freshById.set(fid, f);
      });

      let changed = false;
      const updatedExisting = prev.map((m) => {
        const mid = m._id?.toString();
        if (!mid || mid.startsWith("temp_")) return m;
        const f = freshById.get(mid);
        if (!f) return m;

        const nextIsPinned = f.isPinned !== undefined ? Boolean(f.isPinned) : Boolean(m.isPinned);
        const nextReplyTo = f.replyTo !== undefined ? f.replyTo : m.replyTo;
        const nextReadAt = f.readAt !== undefined ? f.readAt : m.readAt;
        const nextReadBy = Array.isArray(f.readBy) ? f.readBy : m.readBy;
        const nextReactions = Array.isArray(f.reactions) ? f.reactions : m.reactions;

        const differs =
          Boolean(m.isRead) !== Boolean(f.isRead) ||
          (m.readAt || null) !== (nextReadAt || null) ||
          (m.readBy?.length || 0) !== (nextReadBy?.length || 0) ||
          Boolean(m.isPinned) !== nextIsPinned ||
          Boolean(m.isEdited) !== Boolean(f.isEdited) ||
          m.message !== f.message ||
          Boolean(m.deletedForMe) !== Boolean(f.deletedForMe) ||
          Boolean(m.deletedForEveryone) !== Boolean(f.deletedForEveryone) ||
          (m.reactions?.length || 0) !== (nextReactions?.length || 0) ||
          (!m.replyTo && nextReplyTo);

        if (!differs) return m;
        changed = true;
        return {
          ...m,
          isRead: f.isRead,
          readAt: nextReadAt,
          readBy: nextReadBy,
          isPinned: nextIsPinned,
          pinnedAt: f.pinnedAt !== undefined ? f.pinnedAt : m.pinnedAt,
          pinnedBy: f.pinnedBy !== undefined ? f.pinnedBy : m.pinnedBy,
          isEdited: f.isEdited,
          message: f.message,
          attachments: f.attachments,
          deletedForMe: f.deletedForMe,
          deletedForEveryone: f.deletedForEveryone,
          deletedBy: f.deletedBy,
          reactions: nextReactions,
          replyTo: nextReplyTo,
        };
      });

      const existingIds = new Set(prev.map((m) => m._id?.toString()));
      const toAdd = fresh.filter((m) => {
        if (existingIds.has(m._id?.toString())) return false;
        if (m._id?.toString().startsWith("temp_")) return false;
        if ((m.isSystem || m.messageType === "system") && prev.some((p) => (p.isSystem || p.messageType === "system") && p.message === m.message)) {
          return false;
        }
        return true;
      });

      if (!changed && toAdd.length === 0) return prev;
      return [...updatedExisting, ...toAdd];
    };

    if (selectedChatUserRef.current) {
      const peer = selectedChatUserRef.current;
      try {
        const { data: fresh } = await api.get(`/api/chat/history/${peer._id}`);
        if (!fresh || !Array.isArray(fresh)) return;

        const currentIds = new Set(directMessagesRef.current.map((m) => m._id?.toString()));
        const hasNewMsg = fresh.some(
          (m) => !currentIds.has(m._id?.toString()) && !m._id?.toString().startsWith("temp_")
        );

        setDirectMessages((prev) => mergePolledMessages(prev, fresh));
        if (hasNewMsg) playNotificationSound();
      } catch (_) {}
    } else if (selectedGroupRef.current) {
      const grp = selectedGroupRef.current;
      try {
        const { data: fresh } = await api.get(`/api/chat/groups/${grp._id}/history`);
        if (!fresh || !Array.isArray(fresh)) return;

        const current = directMessagesRef.current;
        const currentIds = new Set(current.map((m) => m._id?.toString()));
        const hasNewMsg = fresh.some((m) => {
          if (currentIds.has(m._id?.toString())) return false;
          if (m._id?.toString().startsWith("temp_")) return false;
          if ((m.isSystem || m.messageType === "system") && current.some((c) => (c.isSystem || c.messageType === "system") && c.message === m.message)) {
            return false;
          }
          return true;
        });

        setDirectMessages((prev) => mergePolledMessages(prev, fresh));
        if (hasNewMsg) playNotificationSound();
      } catch (_) {}
    }
  }, [playNotificationSound]);

  const silentPollChatList = useCallback(async () => {
    try {
      const { data } = await api.get("/api/chat/users");
      if (!data || !Array.isArray(data)) return;

      const current = chatListRef.current;
      const hasChanges = data.some(d => {
        const existing = current.find(c => sameId(c._id, d._id));
        return !existing ||
          existing.lastMessage !== d.lastMessage ||
          existing.unreadCount !== d.unreadCount;
      });

      if (hasChanges) {
        setChatList(prev => {
          const activePeer = selectedChatUserRef.current;
          return data.map(d => {
            if (activePeer && sameId(d._id, activePeer._id)) {
              if (d.lastSeen && d.lastSeen !== activePeer.lastSeen) {
                setSelectedChatUser(curr => (curr ? { ...curr, lastSeen: d.lastSeen } : curr));
              }
              return { ...d, unreadCount: 0 };
            }
            return d;
          });
        });
        const total = data.reduce((a, c) => {
          const activePeer = selectedChatUserRef.current;
          if (activePeer && sameId(c._id, activePeer._id)) return a;
          return a + (c.unreadCount || 0);
        }, 0);
        setTotalUnreadCount(total);
      }
    } catch (_) {}
  }, []);

  const silentPollGroups = useCallback(async () => {
    try {
      const { data } = await api.get("/api/chat/groups");
      if (!data || !Array.isArray(data)) return;

      const activeGroup = selectedGroupRef.current;
      setGroups(prev => {
        return data.map(d => {
          if (activeGroup && sameId(d._id, activeGroup._id)) {
            return { ...d, unreadCount: 0 };
          }
          return d;
        });
      });
    } catch (_) {}
  }, []);

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      await silentPollMessages();
      await silentPollChatList();
      await silentPollGroups();
    }, POLL_INTERVAL);
  }, [silentPollMessages, silentPollChatList, silentPollGroups]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!currentUserId) return;
    startPolling();
    return () => stopPolling();
  }, [currentUserId, startPolling, stopPolling]);

  // ─────────────────────────────────────────────────────────────────────────
  // SOCKET CONNECTION & EVENT HANDLERS
  // ─────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUserId) return;

    const token =
      sessionStorage.getItem("token") ||
      sessionStorage.getItem("authToken") || "";

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      upgrade: true,
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      reconnectionAttempts: Infinity,
      timeout: 20000,
      auth: { token },
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketConnected(true);
      socket.emit("authenticate", currentUserIdRef.current);
      socket.emit("presence:get_online", (activeIds) => {
        if (Array.isArray(activeIds)) {
          setOnlineUserIds(new Set(activeIds.map(id => id.toString())));
        }
      });
      // Re-join active group room if already selected
      if (selectedGroupRef.current) {
        socket.emit("join_group", selectedGroupRef.current._id);
      }
    });

    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => setSocketConnected(false));

    // Online / Offline presence broadcast
    socket.on("presence:status", ({ userId, isOnline, lastSeen }) => {
      if (!userId) return;
      const uid = userId.toString();
      setOnlineUserIds(prev => {
        const next = new Set(prev);
        if (isOnline) next.add(uid);
        else next.delete(uid);
        return next;
      });

      if (!isOnline && lastSeen) {
        setTypingUsers(prev => {
          if (!prev.has(uid)) return prev;
          const s = new Set(prev);
          s.delete(uid);
          return s;
        });
        setContacts(prev => prev.map(c => sameId(c._id, uid) ? { ...c, lastSeen, lastMessageTime: lastSeen, isOnline: false } : c));
        setChatList(prev => prev.map(c => sameId(c._id, uid) ? { ...c, lastSeen, lastMessageTime: lastSeen, isOnline: false } : c));
        if (sameId(selectedChatUserRef.current?._id, uid)) {
          setSelectedChatUser(curr => curr ? { ...curr, lastSeen, lastMessageTime: lastSeen, isOnline: false } : curr);
        }
      } else if (isOnline) {
        setContacts(prev => prev.map(c => sameId(c._id, uid) ? { ...c, isOnline: true } : c));
        setChatList(prev => prev.map(c => sameId(c._id, uid) ? { ...c, isOnline: true } : c));
        if (sameId(selectedChatUserRef.current?._id, uid)) {
          setSelectedChatUser(curr => curr ? { ...curr, isOnline: true } : curr);
        }
      }
    });

    // 1-on-1 Message received
    socket.on("receive_message", (msg) => {
      const senderId = msg.sender?._id ?? msg.sender;
      const sidKey = senderId?.toString();
      if (sidKey) {
        if (remoteTypingTimersRef.current[`dm_${sidKey}`]) {
          clearTimeout(remoteTypingTimersRef.current[`dm_${sidKey}`]);
          delete remoteTypingTimersRef.current[`dm_${sidKey}`];
        }
        setTypingUsers(prev => {
          if (!prev.has(sidKey)) return prev;
          const s = new Set(prev);
          s.delete(sidKey);
          return s;
        });
      }
      const activePeer = selectedChatUserRef.current;
      const messageTime = msg.createdAt || new Date().toISOString();

      if (activePeer && sameId(senderId, activePeer._id)) {
        setDirectMessages(prev => {
          if (prev.some(m => sameId(m._id, msg._id))) return prev;
          return [...prev, msg];
        });
        setSelectedChatUser(curr => curr ? {
          ...curr,
          lastSeen: messageTime,
          lastMessageTime: messageTime,
          isOnline: true,
        } : curr);
        api.put(`/api/chat/read/${senderId.toString()}`).catch(() => {});
      } else {
        setChatList(prev => prev.map(u =>
          sameId(u._id, senderId)
            ? { ...u, unreadCount: (u.unreadCount || 0) + 1, lastMessage: msg.message || "📎 Attachment", lastMessageTime: messageTime, lastSeen: messageTime }
            : u
        ));
        setTotalUnreadCount(c => c + 1);
        playNotificationSound();
      }

      window.dispatchEvent(new Event("chatUnreadUpdated"));

      setContacts(prev => prev.map(c =>
        sameId(c._id, senderId)
          ? { ...c, lastSeen: messageTime, lastMessageTime: messageTime, isOnline: true }
          : c
      ));

      setChatList(prev => {
        const sid = senderId?.toString();
        const filtered = prev.filter(u => u._id?.toString() !== sid);
        const existing = prev.find(u => u._id?.toString() === sid)
          || { _id: sid, name: msg.sender?.name || "Unknown" };
        return [{
          ...existing,
          lastMessage: msg.message || "📎 Attachment",
          lastMessageTime: messageTime,
          lastSeen: messageTime,
          isOnline: true,
        }, ...filtered];
      });
    });

    // Group Message received
    socket.on("receive_group_message", (msg) => {
      const activeGroup = selectedGroupRef.current;
      const groupId = msg.groupId?.toString();
      const senderIdStr = (msg.sender?._id ?? msg.sender)?.toString();
      if (groupId && senderIdStr) {
        const timerKey = `grp_${groupId}_${senderIdStr}`;
        if (remoteTypingTimersRef.current[timerKey]) {
          clearTimeout(remoteTypingTimersRef.current[timerKey]);
          delete remoteTypingTimersRef.current[timerKey];
        }
        setGroupTypingUsers(prev => {
          if (!prev[groupId]?.[senderIdStr]) return prev;
          const nextGroup = { ...prev[groupId] };
          delete nextGroup[senderIdStr];
          return { ...prev, [groupId]: nextGroup };
        });
      }

      if (activeGroup && sameId(activeGroup._id, groupId)) {
        setDirectMessages(prev => {
          if (prev.some(m => sameId(m._id, msg._id))) return prev;
          if ((msg.isSystem || msg.messageType === "system") && prev.some(m => (m.isSystem || m.messageType === "system") && m.message === msg.message)) {
            return prev;
          }
          return [...prev, msg];
        });
      } else {
        const isSentByMe = sameId(msg.sender?._id ?? msg.sender, currentUserIdRef.current);
        setGroups(prev => prev.map(g =>
          sameId(g._id, groupId)
            ? {
                ...g,
                unreadCount: isSentByMe ? (g.unreadCount || 0) : (g.unreadCount || 0) + 1,
                lastMessage: {
                  text: msg.message || "📎 Attachment",
                  senderName: msg.sender?.name || "Member",
                  timestamp: msg.createdAt,
                },
              }
            : g
        ));
      }

      window.dispatchEvent(new Event("chatUnreadUpdated"));
    });

    // New Group created
    socket.on("group_created", (newGroup) => {
      setGroups(prev => {
        if (prev.some(g => sameId(g._id, newGroup._id))) return prev;
        return [newGroup, ...prev];
      });
      toast.success(`Added to group: ${newGroup.name}`, { icon: "👥" });
    });

    // Group activity ping (delivered to every member in real time)
    socket.on("group_activity", ({ groupId, lastMessage, senderId }) => {
      const activeGroup = selectedGroupRef.current;
      const isViewingThisGroup = activeGroup && sameId(activeGroup._id, groupId);
      const isSentByMe = senderId && sameId(senderId, currentUserIdRef.current);

      setGroups(prev => prev.map(g => {
        if (!sameId(g._id, groupId)) return g;
        const shouldIncrement = !isViewingThisGroup && !isSentByMe;
        return {
          ...g,
          lastMessage: lastMessage || g.lastMessage,
          unreadCount: shouldIncrement ? (g.unreadCount || 0) + 1 : (isViewingThisGroup ? 0 : (g.unreadCount || 0)),
        };
      }));
      window.dispatchEvent(new Event("chatUnreadUpdated"));
    });

    // Group deleted
    socket.on("group_deleted", ({ groupId }) => {
      setGroups(prev => prev.filter(g => !sameId(g._id, groupId)));
      if (selectedGroupRef.current && sameId(selectedGroupRef.current._id, groupId)) {
        setSelectedGroup(null);
      }
      toast("Group was deleted", { icon: "ℹ️" });
    });

    // Group updated (e.g. new members added)
    socket.on("group_updated", (updatedGroup) => {
      setGroups(prev => prev.map(g => sameId(g._id, updatedGroup._id) ? updatedGroup : g));
      if (selectedGroupRef.current && sameId(selectedGroupRef.current._id, updatedGroup._id)) {
        setSelectedGroup(updatedGroup);
      }
    });

    // Group chat cleared
    socket.on("group_chat_cleared", ({ groupId }) => {
      const grp = selectedGroupRef.current;
      if (grp && sameId(grp._id, groupId)) {
        setDirectMessages([]);
      }
      setGroups(prev => prev.map(g => sameId(g._id, groupId) ? { ...g, lastMessage: { text: "", senderName: "", timestamp: null }, unreadCount: 0 } : g));
    });

    // Direct chat cleared (only clear for the user who initiated the clear)
    socket.on("chat_cleared", ({ clearedBy, peerId }) => {
      if (sameId(clearedBy, currentUserIdRef.current)) {
        const activePeer = selectedChatUserRef.current;
        if (activePeer && sameId(activePeer._id, peerId)) {
          setDirectMessages([]);
        }
        setChatList(prev => prev.map(c => sameId(c._id, peerId) ? { ...c, lastMessage: "", lastMessageTime: null, unreadCount: 0 } : c));
      }
    });

    // Read Receipts
    socket.on("messages_read", ({ readAt } = {}) => {
      setDirectMessages(prev => prev.map(m => {
        const sid = m.sender?._id ?? m.sender;
        if (!sameId(sid, currentUserIdRef.current)) return m;
        return {
          ...m,
          isRead: true,
          readAt: m.readAt || readAt || new Date().toISOString(),
        };
      }));
    });

    // Group Read Receipts
    socket.on("group_messages_read", ({ groupId, userId: readerId, readEntries }) => {
      if (!selectedGroupRef.current || !sameId(selectedGroupRef.current._id, groupId)) return;
      const entries = Array.isArray(readEntries) && readEntries.length > 0
        ? readEntries
        : (readerId ? [{ userId: readerId, readAt: new Date().toISOString() }] : []);
      if (entries.length === 0) return;

      setDirectMessages(prev => prev.map(m => {
        if (!sameId(m.groupId, groupId)) return m;
        const senderIdStr = (m.sender?._id ?? m.sender)?.toString();
        const currentReadBy = Array.isArray(m.readBy) ? m.readBy : [];
        let changed = false;
        const nextReadBy = [...currentReadBy];
        entries.forEach((entry) => {
          const eid = entry.userId?.toString();
          if (!eid || eid === senderIdStr) return;
          if (!nextReadBy.some(r => sameId(r.userId, eid))) {
            nextReadBy.push({ userId: entry.userId, readAt: entry.readAt || new Date().toISOString() });
            changed = true;
          }
        });
        return changed ? { ...m, readBy: nextReadBy } : m;
      }));
    });

    // Message Edited
    socket.on("message_edited", ({ messageId, newMessage }) => {
      setDirectMessages(prev => prev.map(m =>
        sameId(m._id, messageId) ? { ...m, message: newMessage, isEdited: true } : m
      ));
    });

    // Message Deleted (handles Delete for me vs Delete for everyone)
    socket.on("message_deleted", ({ messageId, deleteType, deletedForMe, deletedForEveryone, deletedBy }) => {
      setDirectMessages(prev => prev.map(m => {
        if (!sameId(m._id, messageId)) return m;
        if (deleteType === "for_me" || deletedForMe) {
          return {
            ...m,
            deletedForMe: true,
            message: "Deleted for you",
            attachments: [],
            reactions: [],
            isPinned: false,
          };
        }
        if (deleteType === "for_everyone" || deletedForEveryone) {
          const isMe = sameId(deletedBy?.userId, currentUserIdRef.current);
          return {
            ...m,
            deletedForEveryone: true,
            deletedBy,
            message: isMe ? "Deleted for everyone" : `${deletedBy?.userName || "This person"} deleted this message`,
            attachments: [],
            reactions: [],
            isPinned: false,
          };
        }
        return {
          ...m,
          deletedForEveryone: true,
          message: "This message was deleted",
          attachments: [],
          reactions: [],
          isPinned: false,
        };
      }));
    });

    // Message Reaction toggled
    socket.on("message_reacted", ({ messageId, reactions }) => {
      setDirectMessages(prev => prev.map(m =>
        sameId(m._id, messageId) ? { ...m, reactions } : m
      ));
    });

    // Message Pin toggled
    socket.on("message_pinned", ({ messageId, isPinned, pinnedAt, pinDuration: nextDur, pinExpiresAt, pinnedBy }) => {
      setDirectMessages(prev => prev.map(m =>
        sameId(m._id, messageId)
          ? { ...m, isPinned, pinnedAt, pinDuration: nextDur, pinExpiresAt, pinnedBy }
          : m
      ));
    });

    // 1-on-1 Typing (track globally so both chatlist & open chat header/canvas show it)
    socket.on("user_typing", ({ userId }) => {
      const uid = userId?.toString();
      if (!uid || sameId(uid, currentUserIdRef.current)) return;

      setTypingUsers(prev => {
        if (prev.has(uid)) return prev;
        return new Set([...prev, uid]);
      });

      const timerKey = `dm_${uid}`;
      if (remoteTypingTimersRef.current[timerKey]) clearTimeout(remoteTypingTimersRef.current[timerKey]);
      remoteTypingTimersRef.current[timerKey] = setTimeout(() => {
        setTypingUsers(prev => {
          if (!prev.has(uid)) return prev;
          const s = new Set(prev);
          s.delete(uid);
          return s;
        });
        delete remoteTypingTimersRef.current[timerKey];
      }, 4500);
    });

    socket.on("user_stopped_typing", ({ userId }) => {
      const uid = userId?.toString();
      if (!uid) return;
      if (remoteTypingTimersRef.current[`dm_${uid}`]) {
        clearTimeout(remoteTypingTimersRef.current[`dm_${uid}`]);
        delete remoteTypingTimersRef.current[`dm_${uid}`];
      }
      setTypingUsers(prev => {
        if (!prev.has(uid)) return prev;
        const s = new Set(prev);
        s.delete(uid);
        return s;
      });
    });

    // Group Typing
    socket.on("group_user_typing", ({ groupId, userId, userName }) => {
      const gid = groupId?.toString();
      const uid = userId?.toString();
      if (!gid || !uid || sameId(uid, currentUserIdRef.current)) return;

      setGroupTypingUsers(prev => ({
        ...prev,
        [gid]: { ...(prev[gid] || {}), [uid]: userName || "Member" },
      }));

      const timerKey = `grp_${gid}_${uid}`;
      if (remoteTypingTimersRef.current[timerKey]) clearTimeout(remoteTypingTimersRef.current[timerKey]);
      remoteTypingTimersRef.current[timerKey] = setTimeout(() => {
        setGroupTypingUsers(prev => {
          if (!prev[gid]?.[uid]) return prev;
          const nextGroup = { ...prev[gid] };
          delete nextGroup[uid];
          return { ...prev, [gid]: nextGroup };
        });
        delete remoteTypingTimersRef.current[timerKey];
      }, 4500);
    });

    socket.on("group_user_stopped_typing", ({ groupId, userId }) => {
      const gid = groupId?.toString();
      const uid = userId?.toString();
      if (!gid || !uid) return;
      const timerKey = `grp_${gid}_${uid}`;
      if (remoteTypingTimersRef.current[timerKey]) {
        clearTimeout(remoteTypingTimersRef.current[timerKey]);
        delete remoteTypingTimersRef.current[timerKey];
      }
      setGroupTypingUsers(prev => {
        if (!prev[gid]?.[uid]) return prev;
        const nextGroup = { ...prev[gid] };
        delete nextGroup[uid];
        return { ...prev, [gid]: nextGroup };
      });
    });

    return () => {
      Object.values(remoteTypingTimersRef.current).forEach(clearTimeout);
      remoteTypingTimersRef.current = {};
      socket.disconnect();
    };
  }, [currentUserId, playNotificationSound]);

  // ── Auto-scroll ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isChatLoading && !isSwitchingUser && directChatEndRef.current) {
      setTimeout(() => directChatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    }
  }, [directMessages, isChatLoading, isSwitchingUser]);

  // ── Typing Handlers ──────────────────────────────────────────────────────
  const handleTyping = useCallback((text) => {
    setDirectMsgText(text);
    if (!socketRef.current) return;

    if (selectedChatUser) {
      if (text.trim()) {
        socketRef.current.emit("typing_start", {
          receiverId: selectedChatUser._id,
          senderId: currentUserId,
          senderName: user?.name,
        });
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          socketRef.current?.emit("typing_stop", {
            receiverId: selectedChatUser._id,
            senderId: currentUserId,
          });
        }, 3000);
      } else {
        clearTimeout(typingTimeoutRef.current);
        socketRef.current.emit("typing_stop", {
          receiverId: selectedChatUser._id,
          senderId: currentUserId,
        });
      }
    } else if (selectedGroup) {
      if (text.trim()) {
        socketRef.current.emit("group_typing_start", {
          groupId: selectedGroup._id,
          senderId: currentUserId,
          senderName: user?.name,
        });
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          socketRef.current?.emit("group_typing_stop", {
            groupId: selectedGroup._id,
            senderId: currentUserId,
          });
        }, 3000);
      } else {
        clearTimeout(typingTimeoutRef.current);
        socketRef.current.emit("group_typing_stop", {
          groupId: selectedGroup._id,
          senderId: currentUserId,
        });
      }
    }
  }, [selectedChatUser, selectedGroup, currentUserId, user]);

  // ── Data Fetchers ────────────────────────────────────────────────────────
  const fetchContacts = useCallback(async () => {
    try {
      const { data } = await api.get("/api/chat/contacts");
      if (Array.isArray(data)) {
        setContacts(data.filter(c => !sameId(c._id, currentUserId)));
        const onlineIds = data.filter(c => c.isOnline).map(c => c._id.toString());
        if (onlineIds.length > 0) {
          setOnlineUserIds(prev => new Set([...prev, ...onlineIds]));
        }
      } else {
        const fallback = await getEmployees();
        setContacts(fallback.filter(e => e.isActive !== false && !sameId(e._id, currentUserId)));
      }
    } catch (err) {
      console.error("fetchContacts error:", err);
      try {
        const fallback = await getEmployees();
        setContacts(fallback.filter(e => e.isActive !== false && !sameId(e._id, currentUserId)));
      } catch (_) {}
    }
  }, [currentUserId]);

  const fetchChatList = useCallback(async () => {
    try {
      const { data } = await api.get("/api/chat/users");
      setChatList(data || []);
      setTotalUnreadCount(data.reduce((a, c) => a + (c.unreadCount || 0), 0));
    } catch (err) {
      console.error("fetchChatList:", err);
    } finally {
      setIsListLoading(false);
    }
  }, []);

  const fetchGroups = useCallback(async () => {
    try {
      const { data } = await api.get("/api/chat/groups");
      if (Array.isArray(data)) {
        setGroups(data);
      }
    } catch (err) {
      console.error("fetchGroups error:", err);
    }
  }, []);

  useEffect(() => {
    fetchContacts();
    fetchChatList();
    fetchGroups();
  }, [fetchContacts, fetchChatList, fetchGroups]);

  const markMessagesAsRead = useCallback(async (senderId) => {
    if (!senderId) return;
    try {
      await api.put(`/api/chat/read/${senderId}`);
      setChatList(prev => prev.map(u => sameId(u._id, senderId) ? { ...u, unreadCount: 0 } : u));
      setTotalUnreadCount(prev => {
        const u = chatListRef.current.find(x => sameId(x._id, senderId));
        return u ? Math.max(0, prev - (u.unreadCount || 0)) : prev;
      });
      window.dispatchEvent(new Event("chatUnreadUpdated"));
    } catch (err) {
      console.error("markMessagesAsRead:", err);
    }
  }, []);

  const fetchDirectMessages = useCallback(async (peer, silent = true) => {
    if (!peer) return;
    if (!silent) { setIsChatLoading(true); setDirectMessages([]); }
    try {
      const { data } = await api.get(`/api/chat/history/${peer._id}`);
      if (sameId(selectedChatUserRef.current?._id, peer._id)) {
        setDirectMessages(data || []);
      }
    } catch (err) {
      console.error("fetchDirectMessages:", err);
      if (!silent) toast.error("Failed to load messages");
    } finally {
      setIsChatLoading(false);
    }
  }, []);

  const fetchGroupMessages = useCallback(async (group, silent = true) => {
    if (!group) return;
    if (!silent) { setIsChatLoading(true); setDirectMessages([]); }
    try {
      const { data } = await api.get(`/api/chat/groups/${group._id}/history`);
      if (sameId(selectedGroupRef.current?._id, group._id)) {
        const unique = [];
        const seenIds = new Set();
        const seenSystem = new Set();
        for (const m of (data || [])) {
          const idStr = m._id?.toString();
          if (idStr && seenIds.has(idStr)) continue;
          if (idStr) seenIds.add(idStr);
          if (m.isSystem || m.messageType === "system" || m.senderName === "System") {
            const sKey = `${(m.message || "").trim()}_${m.createdAt ? new Date(m.createdAt).toISOString().slice(0, 16) : ""}`;
            if (seenSystem.has(sKey)) continue;
            seenSystem.add(sKey);
          }
          unique.push(m);
        }
        setDirectMessages(unique);
      }
      setGroups(prev => prev.map(g => sameId(g._id, group._id) ? { ...g, unreadCount: 0 } : g));
      api.put(`/api/chat/groups/${group._id}/read`).catch(() => {});
      window.dispatchEvent(new Event("chatUnreadUpdated"));
    } catch (err) {
      console.error("fetchGroupMessages:", err);
      if (!silent) toast.error("Failed to load group messages");
    } finally {
      setIsChatLoading(false);
    }
  }, []);

  // ── Switch To Direct Chat ────────────────────────────────────────────────
  const handleUserSwitch = useCallback(async (emp) => {
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
    if (sameId(selectedChatUserRef.current?._id, emp._id) || isSwitchingUser) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (selectedChatUserRef.current && socketRef.current) {
      socketRef.current.emit("typing_stop", {
        receiverId: selectedChatUserRef.current._id,
        senderId: currentUserIdRef.current,
      });
    }
    if (selectedGroupRef.current && socketRef.current) {
      socketRef.current.emit("group_typing_stop", {
        groupId: selectedGroupRef.current._id,
        senderId: currentUserIdRef.current,
      });
      socketRef.current.emit("leave_group", selectedGroupRef.current._id);
    }

    setIsSwitchingUser(true);
    setSelectedGroup(null);
    const contactMatch = contacts.find(c => sameId(c._id, emp._id));
    const effectiveLastSeen =
      emp.lastSeen ||
      contactMatch?.lastSeen ||
      emp.lastMessageTime ||
      emp.updatedAt;

    const mergedUser = {
      ...(contactMatch || {}),
      ...emp,
      lastSeen: effectiveLastSeen,
    };
    setSelectedChatUser(mergedUser);
    setDirectSearchTerm("");
    setEditingMessageId(null);
    setReplyToMsg(null);
    setInfoTargetMsg(null);
    setMessageInfoData(null);
    setIsInChatSearchOpen(false);
    setInChatSearchQuery("");
    setInChatMatchIdx(0);
    setSelectionAction(null);
    setSelectedMsgIds(new Set());
    setPinTargetMsg(null);
    setForwardTargetMsgs([]);
    setDeleteTargetMsgs([]);
    setDirectMsgText("");
    setAttachedFiles([]);
    setOpenMenuId(null);
    setReactionPickerMsgId(null);
    setDirectMessages([]);

    await markMessagesAsRead(emp._id);
    await fetchDirectMessages(emp, false);

    setChatList(prev => {
      if (prev.find(u => sameId(u._id, emp._id))) return prev;
      return [emp, ...prev];
    });

    setIsSwitchingUser(false);
  }, [isSwitchingUser, markMessagesAsRead, fetchDirectMessages]);

  // ── Switch To Group Chat ─────────────────────────────────────────────────
  const handleGroupSwitch = useCallback(async (group) => {
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
    if (sameId(selectedGroupRef.current?._id, group._id) || isSwitchingUser) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (selectedChatUserRef.current && socketRef.current) {
      socketRef.current.emit("typing_stop", {
        receiverId: selectedChatUserRef.current._id,
        senderId: currentUserIdRef.current,
      });
    }
    if (selectedGroupRef.current && socketRef.current) {
      socketRef.current.emit("group_typing_stop", {
        groupId: selectedGroupRef.current._id,
        senderId: currentUserIdRef.current,
      });
      socketRef.current.emit("leave_group", selectedGroupRef.current._id);
    }

    setIsSwitchingUser(true);
    setSelectedChatUser(null);
    setSelectedGroup(group);
    setGroups(prev => prev.map(g =>
      sameId(g._id, group._id) ? { ...g, unreadCount: 0 } : g
    ));
    setDirectSearchTerm("");
    setEditingMessageId(null);
    setReplyToMsg(null);
    setInfoTargetMsg(null);
    setMessageInfoData(null);
    setIsInChatSearchOpen(false);
    setInChatSearchQuery("");
    setInChatMatchIdx(0);
    setSelectionAction(null);
    setSelectedMsgIds(new Set());
    setPinTargetMsg(null);
    setForwardTargetMsgs([]);
    setDeleteTargetMsgs([]);
    setDirectMsgText("");
    setAttachedFiles([]);
    setOpenMenuId(null);
    setReactionPickerMsgId(null);
    setDirectMessages([]);

    if (socketRef.current) {
      socketRef.current.emit("join_group", group._id);
    }

    await fetchGroupMessages(group, false);
    setIsSwitchingUser(false);
  }, [isSwitchingUser, fetchGroupMessages]);

  // ── Create Group Action ──────────────────────────────────────────────────
  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) {
      toast.error("Please enter a group name");
      return;
    }
    if (newGroupMemberIds.size === 0) {
      toast.error("Please select at least one colleague");
      return;
    }

    setCreatingGroup(true);
    try {
      const { data } = await api.post("/api/chat/groups", {
        name: newGroupName.trim(),
        description: newGroupDescription.trim(),
        memberIds: Array.from(newGroupMemberIds),
      });

      setGroups(prev => {
        if (prev.some(g => sameId(g._id, data._id))) return prev;
        return [data, ...prev];
      });
      setIsGroupModalOpen(false);
      setNewGroupName("");
      setNewGroupDescription("");
      setNewGroupMemberIds(new Set());
      toast.success("Group created successfully!", { icon: "🎉" });
      handleGroupSwitch(data);
    } catch (err) {
      console.error("handleCreateGroup error:", err);
      toast.error(err.response?.data?.error || "Failed to create group");
    } finally {
      setCreatingGroup(false);
    }
  };

  const isSelectedGroupAdmin = useMemo(() => {
    if (!selectedGroup || !currentUserId) return false;
    if (sameId(selectedGroup.createdBy, currentUserId)) return true;
    if (Array.isArray(selectedGroup.members)) {
      return selectedGroup.members.some(
        m => sameId(m.userId?._id || m.userId, currentUserId) && m.role === "admin"
      );
    }
    return false;
  }, [selectedGroup, currentUserId]);

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm("Are you sure you want to delete this group?")) return;
    try {
      await api.delete(`/api/chat/groups/${groupId}`);
      setGroups(prev => prev.filter(g => !sameId(g._id, groupId)));
      if (selectedGroup && sameId(selectedGroup._id, groupId)) {
        setSelectedGroup(null);
      }
      window.dispatchEvent(new Event("chatUnreadUpdated"));
      toast.success("Group deleted successfully");
    } catch (err) {
      console.error("handleDeleteGroup error:", err);
      toast.error(err.response?.data?.error || "Failed to delete group");
    }
  };

  const handleLeaveGroup = async (groupId) => {
    if (!window.confirm("Are you sure you want to leave this group?")) return;
    try {
      try {
        await api.post(`/api/chat/groups/${groupId}/leave`);
      } catch (postErr) {
        await api.delete(`/api/chat/groups/${groupId}/leave`);
      }
      setGroups(prev => prev.filter(g => !sameId(g._id, groupId)));
      if (selectedGroup && sameId(selectedGroup._id, groupId)) {
        setSelectedGroup(null);
        setDirectMessages([]);
      }
      window.dispatchEvent(new Event("chatUnreadUpdated"));
      toast.success("You have left the group");
    } catch (err) {
      console.error("handleLeaveGroup error:", err);
      toast.error(err.response?.data?.error || "Failed to leave group");
    }
  };

  const handleClearDirectChat = async () => {
    if (!selectedChatUser) return;
    if (!window.confirm(`Are you sure you want to clear your chat history with ${selectedChatUser.name}?`)) return;
    try {
      try {
        await api.delete(`/api/chat/history/${selectedChatUser._id}/clear`);
      } catch (delErr) {
        // Fallback to POST in case DELETE route or proxy is blocked
        await api.post(`/api/chat/history/${selectedChatUser._id}/clear`);
      }
      setDirectMessages([]);
      setChatList(prev => prev.map(c => sameId(c._id, selectedChatUser._id) ? { ...c, lastMessage: "", lastMessageTime: null, unreadCount: 0 } : c));
      window.dispatchEvent(new Event("chatUnreadUpdated"));
      toast.success("Chat cleared for you");
    } catch (err) {
      console.error("Clear chat error:", err);
      const msg = err.response?.data?.error || err.response?.data?.message || err.message || "Failed to clear chat";
      toast.error(msg);
    }
  };

  const handleClearGroupChat = async () => {
    if (!selectedGroup) return;
    if (!window.confirm(`Are you sure you want to clear your chat history for "${selectedGroup.name}"?`)) return;
    try {
      try {
        await api.delete(`/api/chat/groups/${selectedGroup._id}/clear`);
      } catch (delErr) {
        // Fallback to POST in case DELETE route or proxy is blocked
        await api.post(`/api/chat/groups/${selectedGroup._id}/clear`);
      }
      setDirectMessages([]);
      setGroups(prev => prev.map(g => sameId(g._id, selectedGroup._id) ? { ...g, lastMessage: { text: "", senderName: "", timestamp: null }, unreadCount: 0 } : g));
      window.dispatchEvent(new Event("chatUnreadUpdated"));
      toast.success("Chat cleared for you");
    } catch (err) {
      console.error("Clear group chat error:", err);
      const msg = err.response?.data?.error || err.response?.data?.message || err.message || "Failed to clear group chat";
      toast.error(msg);
    }
  };

  const handleAddMembers = async () => {
    if (!selectedGroup) return;
    if (addMemberIds.size === 0) {
      toast.error("Please select at least one colleague to add");
      return;
    }
    setAddingMembers(true);
    try {
      const { data } = await api.post(`/api/chat/groups/${selectedGroup._id}/members`, {
        memberIds: Array.from(addMemberIds),
      });
      const updatedGroup = data.group;
      setSelectedGroup(updatedGroup);
      setGroups(prev => prev.map(g => sameId(g._id, updatedGroup._id) ? updatedGroup : g));
      setIsAddMemberModalOpen(false);
      setAddMemberIds(new Set());
      setAddMemberSearchTerm("");
      toast.success("Colleagues added to group!", { icon: "🎉" });
    } catch (err) {
      console.error("Add members error:", err);
      toast.error(err.response?.data?.error || "Failed to add members");
    } finally {
      setAddingMembers(false);
    }
  };

  const toggleAddMemberSelection = (id) => {
    setAddMemberIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleMemberSelection = (id) => {
    setNewGroupMemberIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ── File Upload Handler ──────────────────────────────────────────────────
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 50 * 1024 * 1024) {
      toast.error("File size cannot exceed 50MB");
      return;
    }

    setIsUploadingFile(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const { data } = await api.post("/api/chat/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setAttachedFiles(prev => [...prev, data]);
      const isVid = isVideoAttachment(data);
      const isAud = isAudioAttachment(data);
      toast.success(
        isVid ? "Video attached" : isAud ? "Audio attached" : "File attached",
        { icon: isVid ? "🎬" : isAud ? "🎵" : "📎" }
      );
    } catch (err) {
      console.error("Upload error:", err);
      toast.error(err.response?.data?.error || "Failed to upload file");
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownloadAttachment = async (att, attachmentKey) => {
    if (!att?.url || downloadingAttachmentKey === attachmentKey) return;
    setDownloadingAttachmentKey(attachmentKey);
    try {
      const fileName = att.fileName || "document";
      const response = await api.get("/api/chat/download", {
        params: { url: att.url, fileName },
        responseType: "blob",
      });
      const blobUrl = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      let errMsg = "Failed to download file";
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          errMsg = parsed.error || parsed.message || errMsg;
        } catch {
          // ignore non-JSON blob errors
        }
      } else if (err.response?.data?.error || err.response?.data?.message) {
        errMsg = err.response.data.error || err.response.data.message;
      }
      console.error("Download attachment error:", err.response?.status, errMsg, err);
      toast.error(errMsg);
    } finally {
      setDownloadingAttachmentKey(null);
    }
  };

  const removeAttachment = (index) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  // ── Push-to-Talk / Voice Recording Handlers ──────────────────────────────
  const startRecording = async () => {
    if (isRecording) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        toast.error("Audio recording is not supported in this browser");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];

      let mimeType = "";
      if (typeof MediaRecorder.isTypeSupported === "function") {
        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          mimeType = "audio/webm;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/webm")) {
          mimeType = "audio/webm";
        } else if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
          mimeType = "audio/ogg;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        }
      }

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingDuration(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Microphone access error:", err);
      toast.error("Microphone access was denied or is unavailable");
    }
  };

  const stopRecordingCleanup = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach(track => track.stop());
      audioStreamRef.current = null;
    }
    setIsRecording(false);
    setRecordingDuration(0);
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopRecordingCleanup();
    audioChunksRef.current = [];
    toast("Voice recording cancelled", { icon: "🗑️" });
  };

  const sendVoiceNoteMessage = async (voiceAttachment) => {
    if (!selectedChatUser && !selectedGroup) return;

    const messageToSend = directMsgText.trim();
    setDirectMsgText("");

    const tempId = `temp_${Date.now()}`;
    const optimisticMsg = {
      _id: tempId,
      message: messageToSend,
      attachments: [voiceAttachment],
      sender: { _id: currentUserId, name: user?.name },
      createdAt: new Date().toISOString(),
      isPending: true,
      isSending: true,
      isRead: false,
    };

    if (selectedChatUser) {
      optimisticMsg.receiver = selectedChatUser._id;
      setDirectMessages(prev => [...prev, optimisticMsg]);
      setChatList(prev => {
        const filtered = prev.filter(u => !sameId(u._id, selectedChatUser._id));
        return [{
          ...selectedChatUser,
          lastMessage: messageToSend || "🎤 Voice message",
          lastMessageTime: new Date().toISOString(),
        }, ...filtered];
      });

      try {
        const { data } = await api.post("/api/chat/send", {
          receiverId: selectedChatUser._id,
          message: messageToSend,
          attachments: [voiceAttachment],
        });
        setDirectMessages(prev => {
          const alreadyExists = prev.some(m => sameId(m._id, data._id));
          if (alreadyExists) return prev.filter(m => m._id !== tempId);
          return prev.map(m => m._id === tempId ? { ...data, isSending: false, isPending: false } : m);
        });
      } catch (err) {
        console.error("sendVoiceNoteMessage error:", err);
        toast.error("Failed to send voice message");
        setDirectMessages(prev => prev.filter(m => m._id !== tempId));
      }
    } else if (selectedGroup) {
      optimisticMsg.groupId = selectedGroup._id;
      setDirectMessages(prev => [...prev, optimisticMsg]);
      setGroups(prev => prev.map(g =>
        sameId(g._id, selectedGroup._id)
          ? {
              ...g,
              lastMessage: {
                text: messageToSend || "🎤 Voice message",
                senderName: user?.name || "You",
                timestamp: new Date().toISOString(),
              },
            }
          : g
      ));

      try {
        const { data } = await api.post(`/api/chat/groups/${selectedGroup._id}/send`, {
          message: messageToSend,
          attachments: [voiceAttachment],
        });
        setDirectMessages(prev => {
          const alreadyExists = prev.some(m => sameId(m._id, data._id));
          if (alreadyExists) return prev.filter(m => m._id !== tempId);
          return prev.map(m => m._id === tempId ? { ...data, isSending: false, isPending: false } : m);
        });
      } catch (err) {
        console.error("sendGroupVoiceNote error:", err);
        toast.error("Failed to send voice message");
        setDirectMessages(prev => prev.filter(m => m._id !== tempId));
      }
    }
  };

  const stopAndSendRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;

    const recordedDuration = recordingDuration;
    const recorder = mediaRecorderRef.current;
    recorder.onstop = async () => {
      try {
        const chunks = audioChunksRef.current;
        if (!chunks.length) return;
        setIsUploadingVoice(true);

        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: mimeType });
        const ext = mimeType.includes("mp4") ? ".m4a" : mimeType.includes("ogg") ? ".ogg" : ".weba";
        const file = new File([blob], `voice_note_${Date.now()}${ext}`, { type: blob.type });

        const formData = new FormData();
        formData.append("file", file);

        const { data } = await api.post("/api/chat/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        await sendVoiceNoteMessage({ ...data, fileType: "audio", isVoiceNote: true, duration: recordedDuration });
      } catch (err) {
        console.error("Voice note upload error:", err);
        toast.error(err.response?.data?.error || "Failed to upload voice message");
      } finally {
        setIsUploadingVoice(false);
        audioChunksRef.current = [];
      }
    };

    recorder.stop();
    stopRecordingCleanup();
  };

  // ── Send Message ─────────────────────────────────────────────────────────
  const handleSendMessage = useCallback(async () => {
    const hasText = !!directMsgText.trim();
    const hasAttachments = attachedFiles.length > 0;

    if ((!hasText && !hasAttachments) || (!selectedChatUser && !selectedGroup) || isSendingRef.current || sendingMessage) return;

    // Synchronous lock to prevent any rapid repeat/double enter
    isSendingRef.current = true;
    const messageToSend = directMsgText.trim();
    const attachmentsToSend = [...attachedFiles];
    const activeReply = editingMessageId ? null : replyToMsg;
    const replyPayload = activeReply
      ? {
          messageId: activeReply._id,
          senderName: sameId(activeReply.sender?._id ?? activeReply.sender, currentUserId)
            ? "You"
            : (activeReply.sender?.name || selectedChatUser?.name || "Colleague"),
          message: activeReply.message?.trim() || "",
          attachmentLabel:
            !activeReply.message?.trim() && Array.isArray(activeReply.attachments) && activeReply.attachments.length > 0
              ? getAttachmentLabel(activeReply.attachments)
              : "",
        }
      : null;

    setDirectMsgText("");
    setAttachedFiles([]);
    if (!editingMessageId) setReplyToMsg(null);
    setShowEmojiPicker(false);
    setSendingMessage(true);

    const tempId = `temp_${Date.now()}`;
    const optimisticMsg = {
      _id: tempId,
      message: messageToSend,
      attachments: attachmentsToSend,
      replyTo: replyPayload,
      sender: { _id: currentUserId, name: user?.name },
      createdAt: new Date().toISOString(),
      isPending: true,
      isSending: true,
      isRead: false,
    };

    if (selectedChatUser) {
      optimisticMsg.receiver = selectedChatUser._id;
      socketRef.current?.emit("typing_stop", {
        receiverId: selectedChatUser._id,
        senderId: currentUserId,
      });
      setDirectMessages(prev => [...prev, optimisticMsg]);

      setChatList(prev => {
        const filtered = prev.filter(u => !sameId(u._id, selectedChatUser._id));
        return [{
          ...selectedChatUser,
          lastMessage: messageToSend || getAttachmentLabel(attachmentsToSend),
          lastMessageTime: new Date().toISOString(),
        }, ...filtered];
      });

      try {
        if (editingMessageId) {
          await api.put(`/api/chat/${editingMessageId}`, { message: messageToSend });
          setEditingMessageId(null);
          setDirectMessages(prev => prev.filter(m => m._id !== tempId));
          await fetchDirectMessages(selectedChatUser, true);
        } else {
          const { data } = await api.post("/api/chat/send", {
            receiverId: selectedChatUser._id,
            message: messageToSend,
            attachments: attachmentsToSend,
            ...(replyPayload ? { replyTo: replyPayload } : {}),
          });
          const normalizedData = replyPayload && !data?.replyTo ? { ...data, replyTo: replyPayload } : data;
          setDirectMessages(prev => {
            const alreadyExists = prev.some(m => sameId(m._id, normalizedData._id));
            if (alreadyExists) {
              return prev
                .filter(m => m._id !== tempId)
                .map(m => (sameId(m._id, normalizedData._id) && !m.replyTo && normalizedData.replyTo ? { ...m, replyTo: normalizedData.replyTo } : m));
            }
            return prev.map(m => m._id === tempId ? { ...normalizedData, isSending: false, isPending: false } : m);
          });
        }
      } catch (err) {
        console.error("handleSendMessage error:", err);
        toast.error("Failed to send message");
        setDirectMessages(prev => prev.filter(m => m._id !== tempId));
      } finally {
        setSendingMessage(false);
        setTimeout(() => {
          isSendingRef.current = false;
        }, 300);
      }
    } else if (selectedGroup) {
      optimisticMsg.groupId = selectedGroup._id;
      socketRef.current?.emit("group_typing_stop", {
        groupId: selectedGroup._id,
        senderId: currentUserId,
      });
      setDirectMessages(prev => [...prev, optimisticMsg]);

      setGroups(prev => prev.map(g =>
        sameId(g._id, selectedGroup._id)
          ? {
              ...g,
              lastMessage: {
                text: messageToSend || getAttachmentLabel(attachmentsToSend),
                senderName: user?.name || "You",
                timestamp: new Date().toISOString(),
              },
            }
          : g
      ));

      try {
        const { data } = await api.post(`/api/chat/groups/${selectedGroup._id}/send`, {
          message: messageToSend,
          attachments: attachmentsToSend,
          ...(replyPayload ? { replyTo: replyPayload } : {}),
        });
        const normalizedData = replyPayload && !data?.replyTo ? { ...data, replyTo: replyPayload } : data;
        setDirectMessages(prev => {
          const alreadyExists = prev.some(m => sameId(m._id, normalizedData._id));
          if (alreadyExists) {
            return prev
              .filter(m => m._id !== tempId)
              .map(m => (sameId(m._id, normalizedData._id) && !m.replyTo && normalizedData.replyTo ? { ...m, replyTo: normalizedData.replyTo } : m));
          }
          return prev.map(m => m._id === tempId ? { ...normalizedData, isSending: false, isPending: false } : m);
        });
      } catch (err) {
        console.error("handleGroupSendMessage error:", err);
        toast.error("Failed to send message");
        setDirectMessages(prev => prev.filter(m => m._id !== tempId));
      } finally {
        setSendingMessage(false);
        setTimeout(() => {
          isSendingRef.current = false;
        }, 300);
      }
    }
  }, [
    directMsgText, attachedFiles, selectedChatUser, selectedGroup,
    sendingMessage, editingMessageId, replyToMsg, currentUserId, user, fetchDirectMessages
  ]);

  // ── Reaction Toggle ──────────────────────────────────────────────────────
  const handleToggleReaction = async (messageId, emoji) => {
    try {
      // Optimistic reaction update
      setDirectMessages(prev => prev.map(m => {
        if (!sameId(m._id, messageId)) return m;
        const currentReactions = m.reactions || [];
        const existingIdx = currentReactions.findIndex(
          r => sameId(r.userId, currentUserId) && r.emoji === emoji
        );
        let updated;
        if (existingIdx > -1) {
          updated = currentReactions.filter((_, i) => i !== existingIdx);
        } else {
          updated = [...currentReactions, { userId: currentUserId, userName: user?.name, emoji }];
        }
        return { ...m, reactions: updated };
      }));

      await api.post(`/api/chat/messages/${messageId}/react`, { emoji });
    } catch (err) {
      console.error("Reaction error:", err);
    }
  };

  const getCopyableMessageContent = useCallback((msg) => {
    const text = msg?.message?.trim();
    if (text) return text;
    if (Array.isArray(msg?.attachments) && msg.attachments.length > 0) {
      return msg.attachments
        .map((a) => (a.url ? `${a.fileName || "Attachment"} (${a.url})` : a.fileName || "Attachment"))
        .join("\n");
    }
    return "";
  }, []);

  const writeToClipboard = useCallback(async (text) => {
    if (!text) return false;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }, []);

  const scrollToMessage = useCallback((msgId) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (!el) {
      toast("Original message is outside loaded history");
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(msgId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedMsgId(null);
    }, 1600);
  }, []);

  const startReplying = useCallback((msg) => {
    setEditingMessageId(null);
    setReplyToMsg(msg);
    setOpenMenuId(null);
    setTimeout(() => messageInputRef.current?.focus(), 0);
  }, []);

  const copyMessageText = useCallback(async (msg) => {
    setOpenMenuId(null);
    const content = getCopyableMessageContent(msg);
    if (!content) {
      toast.error("Nothing to copy");
      return;
    }
    try {
      await writeToClipboard(content);
      toast.success("Copied to clipboard");
    } catch (err) {
      console.error("Copy error:", err);
      toast.error("Failed to copy message");
    }
  }, [getCopyableMessageContent, writeToClipboard]);

  const inChatSearchMatches = useMemo(() => {
    const q = inChatSearchQuery.trim().toLowerCase();
    if (!isInChatSearchOpen || !q) return [];
    return directMessages
      .filter((m) => {
        if (!m?._id) return false;
        const isSys = m.isSystem || m.messageType === "system" || m.senderName === "System" || m.systemAction;
        if (isSys || m.deletedForMe || m.deletedForEveryone) return false;
        const textMatch = (m.message || "").toLowerCase().includes(q);
        const attMatch = Array.isArray(m.attachments) && m.attachments.some((a) =>
          (a.fileName || "").toLowerCase().includes(q)
        );
        return textMatch || attMatch;
      })
      .map((m) => m._id.toString());
  }, [directMessages, isInChatSearchOpen, inChatSearchQuery]);

  const openInChatSearch = useCallback(() => {
    setIsHeaderMenuOpen(false);
    setSelectionAction(null);
    setSelectedMsgIds(new Set());
    setIsInChatSearchOpen(true);
    setInChatSearchQuery("");
    setInChatMatchIdx(0);
    setTimeout(() => inChatSearchInputRef.current?.focus(), 0);
  }, []);

  const closeInChatSearch = useCallback(() => {
    setIsInChatSearchOpen(false);
    setInChatSearchQuery("");
    setInChatMatchIdx(0);
  }, []);

  useEffect(() => {
    if (!isInChatSearchOpen || inChatSearchMatches.length === 0) {
      setInChatMatchIdx(0);
      return;
    }
    const lastIdx = inChatSearchMatches.length - 1;
    setInChatMatchIdx(lastIdx);
    scrollToMessage(inChatSearchMatches[lastIdx]);
  }, [isInChatSearchOpen, inChatSearchMatches, scrollToMessage]);

  const stepInChatSearch = useCallback((direction) => {
    const total = inChatSearchMatches.length;
    if (total === 0) return;
    setInChatMatchIdx((prev) => {
      const next = (prev + direction + total) % total;
      scrollToMessage(inChatSearchMatches[next]);
      return next;
    });
  }, [inChatSearchMatches, scrollToMessage]);

  const startSelectionMode = useCallback((action, initialMsg) => {
    setOpenMenuId(null);
    setReactionPickerMsgId(null);
    setSelectionAction(action);
    setSelectedMsgIds(initialMsg?._id ? new Set([initialMsg._id.toString()]) : new Set());
  }, []);

  const cancelSelectionMode = useCallback(() => {
    setSelectionAction(null);
    setSelectedMsgIds(new Set());
  }, []);

  const toggleSelectMessage = useCallback((msg) => {
    if (!msg?._id || !selectionAction) return;
    const isSys = msg.isSystem || msg.messageType === "system" || msg.senderName === "System" || msg.systemAction;
    if (isSys || msg.isPending || msg.isSending) return;
    if ((selectionAction === "forward" || selectionAction === "share") && (msg.deletedForMe || msg.deletedForEveryone)) return;
    if (selectionAction === "delete" && msg.deletedForMe) return;

    const mid = msg._id.toString();
    setSelectedMsgIds((prev) => {
      const next = new Set(prev);
      if (next.has(mid)) next.delete(mid);
      else next.add(mid);
      return next;
    });
  }, [selectionAction]);

  const openForwardModalFromSelection = useCallback(() => {
    const msgs = directMessages.filter((m) => m?._id && selectedMsgIds.has(m._id.toString()));
    if (msgs.length === 0) {
      toast.error("Select at least one message to forward");
      return;
    }
    setForwardTargetMsgs(msgs);
    setForwardSearchTerm("");
    setForwardingTargets(new Set());
  }, [directMessages, selectedMsgIds]);

  const toggleForwardTarget = useCallback((targetKey) => {
    setForwardingTargets((prev) => {
      const next = new Set(prev);
      if (next.has(targetKey)) next.delete(targetKey);
      else next.add(targetKey);
      return next;
    });
  }, []);

  const executeForwardMessage = useCallback(async () => {
    if (forwardTargetMsgs.length === 0 || forwardingTargets.size === 0 || isForwarding) return;
    setIsForwarding(true);
    const targets = Array.from(forwardingTargets);
    let sentTargets = 0;

    try {
      for (const key of targets) {
        if (key.startsWith("dm_")) {
          const receiverId = key.slice(3);
          for (const sourceMsg of forwardTargetMsgs) {
            const { data } = await api.post("/api/chat/send", {
              receiverId,
              message: sourceMsg.message || "",
              attachments: Array.isArray(sourceMsg.attachments) ? sourceMsg.attachments : [],
              isForwarded: true,
            });
            const normalized = data?.isForwarded ? data : { ...data, isForwarded: true };
            if (selectedChatUser && sameId(receiverId, selectedChatUser._id)) {
              setDirectMessages((prev) => (
                prev.some((m) => sameId(m._id, normalized._id)) ? prev : [...prev, normalized]
              ));
            }
            setChatList((prev) => {
              const match = prev.find((u) => sameId(u._id, receiverId)) || contacts.find((u) => sameId(u._id, receiverId));
              if (!match) return prev;
              const filtered = prev.filter((u) => !sameId(u._id, receiverId));
              return [{
                ...match,
                lastMessage: normalized.message || getAttachmentLabel(normalized.attachments || []),
                lastMessageTime: normalized.createdAt || new Date().toISOString(),
              }, ...filtered];
            });
          }
          sentTargets += 1;
        } else if (key.startsWith("group_")) {
          const groupId = key.slice(6);
          for (const sourceMsg of forwardTargetMsgs) {
            const { data } = await api.post(`/api/chat/groups/${groupId}/send`, {
              message: sourceMsg.message || "",
              attachments: Array.isArray(sourceMsg.attachments) ? sourceMsg.attachments : [],
              isForwarded: true,
            });
            const normalized = data?.isForwarded ? data : { ...data, isForwarded: true };
            if (selectedGroup && sameId(groupId, selectedGroup._id)) {
              setDirectMessages((prev) => (
                prev.some((m) => sameId(m._id, normalized._id)) ? prev : [...prev, normalized]
              ));
            }
            setGroups((prev) => prev.map((g) => (
              sameId(g._id, groupId)
                ? {
                    ...g,
                    lastMessage: {
                      text: normalized.message || getAttachmentLabel(normalized.attachments || []),
                      senderName: user?.name || "You",
                      timestamp: normalized.createdAt || new Date().toISOString(),
                    },
                  }
                : g
            )));
          }
          sentTargets += 1;
        }
      }

      const msgLabel = forwardTargetMsgs.length === 1 ? "Message" : `${forwardTargetMsgs.length} messages`;
      toast.success(sentTargets === 1 ? `${msgLabel} forwarded` : `${msgLabel} forwarded to ${sentTargets} chats`);
      setForwardTargetMsgs([]);
      setForwardingTargets(new Set());
      setForwardSearchTerm("");
      setSelectionAction(null);
      setSelectedMsgIds(new Set());
    } catch (err) {
      console.error("Forward message error:", err);
      toast.error(err.response?.data?.error || "Failed to forward message");
    } finally {
      setIsForwarding(false);
    }
  }, [forwardTargetMsgs, forwardingTargets, isForwarding, selectedChatUser, selectedGroup, contacts, user]);

  const togglePinMessage = useCallback(async (msg, explicitPin, duration = "7d") => {
    setOpenMenuId(null);
    if (!msg?._id) return;
    const prevPinned = Boolean(msg.isPinned);
    const nextPinned = typeof explicitPin === "boolean" ? explicitPin : !prevPinned;
    const now = new Date();
    const durationMs =
      duration === "24h" ? 24 * 60 * 60 * 1000 :
      duration === "7d" ? 7 * 24 * 60 * 60 * 1000 :
      null;
    const localExpiresAt = nextPinned && durationMs ? new Date(now.getTime() + durationMs).toISOString() : null;

    setDirectMessages((prev) =>
      prev.map((m) =>
        sameId(m._id, msg._id)
          ? {
              ...m,
              isPinned: nextPinned,
              pinnedAt: nextPinned ? now.toISOString() : null,
              pinDuration: nextPinned ? duration : null,
              pinExpiresAt: localExpiresAt,
              pinnedBy: nextPinned ? { userId: currentUserId, name: user?.name || "You" } : { userId: null, name: "" },
            }
          : m
      )
    );

    try {
      const { data } = await api.post(`/api/chat/messages/${msg._id}/pin`, {
        pin: nextPinned,
        ...(nextPinned ? { duration } : {}),
      });
      setDirectMessages((prev) =>
        prev.map((m) =>
          sameId(m._id, msg._id)
            ? {
                ...m,
                isPinned: data.isPinned,
                pinnedAt: data.pinnedAt,
                pinDuration: data.pinDuration,
                pinExpiresAt: data.pinExpiresAt,
                pinnedBy: data.pinnedBy,
              }
            : m
        )
      );
      toast.success(nextPinned ? "Message pinned" : "Message unpinned");
    } catch (err) {
      console.error("Pin message error:", err);
      if (err?.response?.status === 404) {
        toast.success(nextPinned ? "Pinned in chat view" : "Unpinned in chat view");
        return;
      }
      setDirectMessages((prev) =>
        prev.map((m) =>
          sameId(m._id, msg._id)
            ? {
                ...m,
                isPinned: prevPinned,
                pinnedAt: msg.pinnedAt || null,
                pinDuration: msg.pinDuration || null,
                pinExpiresAt: msg.pinExpiresAt || null,
                pinnedBy: msg.pinnedBy || null,
              }
            : m
        )
      );
      toast.error(err.response?.data?.error || "Failed to update pin");
    }
  }, [currentUserId, user]);

  const handlePinMenuClick = useCallback((msg) => {
    setOpenMenuId(null);
    if (!msg?._id) return;
    if (msg.isPinned) {
      togglePinMessage(msg, false);
    } else {
      setPinDuration("7d");
      setPinTargetMsg(msg);
    }
  }, [togglePinMessage]);

  const formatMessageInfoTime = useCallback((ts) => {
    if (!ts) return "-";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "-";

    const now = new Date();
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);

    const timePart = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
    if (d.toDateString() === now.toDateString()) return `Today at ${timePart}`;
    if (d.toDateString() === yesterday.toDateString()) return `Yesterday at ${timePart}`;
    const datePart = d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    return `${datePart} at ${timePart}`;
  }, []);

  const buildLocalMessageInfoFallback = useCallback((msg) => {
    const senderIdStr = (msg?.sender?._id ?? msg?.sender)?.toString();
    if (msg?.groupId || selectedGroup) {
      const members = Array.isArray(selectedGroup?.members) ? selectedGroup.members : [];
      const readByRaw = Array.isArray(msg?.readBy) ? msg.readBy : [];
      const readAtMap = new Map();
      readByRaw.forEach((r) => {
        const rid = r?.userId?.toString();
        if (!rid || rid === senderIdStr) return;
        readAtMap.set(rid, r.readAt || msg.createdAt);
      });

      const readBy = [];
      const deliveredTo = [];
      const seen = new Set();

      members.forEach((m) => {
        const uid = (m.user?._id ?? m.userId)?.toString();
        const rawUid = m.userId?.toString();
        if (!uid || uid === senderIdStr || rawUid === senderIdStr || seen.has(uid)) return;
        seen.add(uid);

        const matchedRead = readAtMap.get(uid) || (rawUid ? readAtMap.get(rawUid) : null);
        const profile = {
          userId: uid,
          name: m.user?.name || "Member",
          employeeId: m.user?.employeeId || "",
          department: m.user?.department || "",
          positionName: m.user?.positionName || "",
          profileImageUrl: m.user?.profileImageUrl || null,
        };
        if (matchedRead) {
          readBy.push({ ...profile, readAt: matchedRead });
        } else {
          deliveredTo.push({ ...profile, deliveredAt: msg.createdAt });
        }
      });

      readBy.sort((a, b) => new Date(b.readAt) - new Date(a.readAt));
      deliveredTo.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

      return {
        isGroup: true,
        messageId: msg._id,
        createdAt: msg.createdAt,
        readBy,
        deliveredTo,
      };
    }

    return {
      isGroup: false,
      messageId: msg._id,
      createdAt: msg.createdAt,
      isRead: Boolean(msg.isRead),
      readAt: msg.readAt || null,
      deliveredAt: msg.createdAt,
    };
  }, [selectedGroup]);

  const openMessageInfo = useCallback(async (msg) => {
    setOpenMenuId(null);
    if (!msg?._id) return;

    setInfoTargetMsg(msg);
    setMessageInfoData(buildLocalMessageInfoFallback(msg));
    setIsLoadingMessageInfo(true);

    try {
      const { data } = await api.get(`/api/chat/messages/${msg._id}/info`);
      if (data && typeof data === "object") {
        setMessageInfoData(data);
      }
    } catch (err) {
      if (err?.response?.status !== 404) {
        console.error("Message info error:", err);
      }
    } finally {
      setIsLoadingMessageInfo(false);
    }
  }, [buildLocalMessageInfoFallback]);

  const executeShareSelectedMessages = useCallback(async () => {
    if (isSharingMessages) return;
    const msgs = directMessages.filter((m) => m?._id && selectedMsgIds.has(m._id.toString()));
    if (msgs.length === 0) {
      toast.error("Select at least one message to share");
      return;
    }

    const textParts = msgs
      .map((m) => m.message?.trim())
      .filter(Boolean);
    const cleanText = textParts.join("\n\n");

    const attachmentEntries = msgs.flatMap((m) =>
      Array.isArray(m.attachments) ? m.attachments.filter((a) => a?.url) : []
    );

    if (!cleanText && attachmentEntries.length === 0) {
      toast.error("Nothing to share");
      return;
    }

    const EXT_TO_MIME = {
      pdf: "application/pdf",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      gif: "image/gif",
      mp4: "video/mp4",
      webm: "audio/webm",
      weba: "audio/webm",
      mp3: "audio/mpeg",
      wav: "audio/wav",
      ogg: "audio/ogg",
      m4a: "audio/mp4",
      txt: "text/plain",
      csv: "text/csv",
      rtf: "application/rtf",
      json: "application/json",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };

    const resolveShareMimeType = (att, blobType) => {
      if (blobType && blobType !== "application/octet-stream") return blobType;
      const nameOrUrl = att.fileName || att.url || "";
      const ext = nameOrUrl.split("?")[0].split(".").pop()?.toLowerCase();
      return (ext && EXT_TO_MIME[ext]) || "application/octet-stream";
    };

    setIsSharingMessages(true);
    try {
      // 1) Try sharing real File objects via Web Share API when attachments exist
      if (
        attachmentEntries.length > 0 &&
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function"
      ) {
        try {
          const downloadedFiles = await Promise.all(
            attachmentEntries.map(async (att, idx) => {
              const fileName = att.fileName || `attachment_${idx + 1}`;
              const response = await api.get("/api/chat/download", {
                params: { url: att.url, fileName },
                responseType: "blob",
              });
              const mimeType = resolveShareMimeType(att, response.data?.type);
              return new File([response.data], fileName, { type: mimeType });
            })
          );

          if (downloadedFiles.length > 0 && navigator.canShare({ files: downloadedFiles })) {
            await navigator.share({
              files: downloadedFiles,
              ...(cleanText ? { text: cleanText } : {}),
            });
            setSelectionAction(null);
            setSelectedMsgIds(new Set());
            return;
          }
        } catch (fileShareErr) {
          if (fileShareErr?.name === "AbortError") return;
          // Fall through cleanly to URL/text sharing if file sharing isn't supported for this type
        }
      }

      // 2) Text-only share or fallback when file sharing isn't supported by the browser
      const fallbackUrlLines = attachmentEntries.map((a) =>
        a.fileName ? `${a.fileName}: ${a.url}` : a.url
      );
      const fallbackClipboardText = [cleanText, ...fallbackUrlLines].filter(Boolean).join("\n\n");

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          if (cleanText && attachmentEntries.length === 0) {
            await navigator.share({ text: cleanText });
          } else if (attachmentEntries.length === 1) {
            await navigator.share({
              ...(cleanText ? { text: cleanText } : {}),
              url: attachmentEntries[0].url,
            });
          } else {
            await navigator.share({ text: fallbackClipboardText });
          }
          setSelectionAction(null);
          setSelectedMsgIds(new Set());
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }

      await writeToClipboard(fallbackClipboardText);
      toast.success(
        msgs.length === 1
          ? "Copied to clipboard to share"
          : `Copied ${msgs.length} messages to share`
      );
      setSelectionAction(null);
      setSelectedMsgIds(new Set());
    } catch (err) {
      console.error("Share messages error:", err);
      toast.error("Failed to share messages");
    } finally {
      setIsSharingMessages(false);
    }
  }, [isSharingMessages, directMessages, selectedMsgIds, writeToClipboard]);

  const latestPinnedMessage = useMemo(() => {
    const nowMs = Date.now();
    const pinned = directMessages.filter((m) => {
      if (!m.isPinned || m.deletedForMe || m.deletedForEveryone) return false;
      if (m.pinExpiresAt && new Date(m.pinExpiresAt).getTime() <= nowMs) return false;
      return true;
    });
    if (pinned.length === 0) return null;
    return pinned.reduce((latest, cur) => {
      const latestTs = latest.pinnedAt ? new Date(latest.pinnedAt).getTime() : 0;
      const curTs = cur.pinnedAt ? new Date(cur.pinnedAt).getTime() : 0;
      return curTs >= latestTs ? cur : latest;
    }, pinned[0]);
  }, [directMessages]);

  const renderSearchHighlightedText = useCallback((text) => {
    const q = inChatSearchQuery.trim();
    if (!isInChatSearchOpen || !q || !text) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    const parts = text.split(regex);
    return parts.map((part, idx) => (
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-amber-200/90 text-slate-900 rounded px-0.5 font-semibold">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    ));
  }, [isInChatSearchOpen, inChatSearchQuery]);

  const startEditing = useCallback((msg) => {
    setReplyToMsg(null);
    setEditingMessageId(msg._id);
    setDirectMsgText(msg.message);
    setOpenMenuId(null);
    setTimeout(() => messageInputRef.current?.focus(), 0);
  }, []);

  const openDeleteModalFromSelection = useCallback(() => {
    const msgs = directMessages.filter((m) => m?._id && selectedMsgIds.has(m._id.toString()));
    if (msgs.length === 0) {
      toast.error("Select at least one message to delete");
      return;
    }
    setDeleteTargetMsgs(msgs);
  }, [directMessages, selectedMsgIds]);

  const executeDeleteMessages = useCallback(async (msgIds, deleteType = "for_everyone") => {
    const idsList = (Array.isArray(msgIds) ? msgIds : [msgIds]).filter(Boolean).map((id) => id.toString());
    if (idsList.length === 0) return;
    const idSet = new Set(idsList);

    setDeleteTargetMsgs([]);
    setSelectionAction(null);
    setSelectedMsgIds(new Set());
    setReplyToMsg((prev) => (prev && idSet.has(prev._id?.toString()) ? null : prev));

    // Optimistic UI update
    setDirectMessages((prev) =>
      prev.map((m) => {
        if (!idSet.has(m._id?.toString())) return m;
        if (deleteType === "for_me") {
          return {
            ...m,
            deletedForMe: true,
            message: "Deleted for you",
            attachments: [],
            reactions: [],
            isPinned: false,
          };
        }
        return {
          ...m,
          deletedForEveryone: true,
          deletedBy: { userId: currentUserId, userName: user?.name || "You" },
          message: "Deleted for everyone",
          attachments: [],
          reactions: [],
          isPinned: false,
        };
      })
    );

    try {
      await Promise.all(
        idsList.map(async (id) => {
          try {
            await api.delete(`/api/chat/${id}?deleteType=${deleteType}`);
          } catch {
            await api.post(`/api/chat/${id}/delete`, { deleteType });
          }
        })
      );
      const countText = idsList.length === 1 ? "Message" : `${idsList.length} messages`;
      toast.success(
        deleteType === "for_me"
          ? `${countText} deleted for you`
          : `${countText} deleted for everyone`
      );
    } catch (err) {
      console.error("Delete message error:", err);
      toast.error(err.response?.data?.error || "Failed to delete message");
    }
  }, [currentUserId, user]);

  const handleEmojiClick = (emojiData) => {
    setDirectMsgText(prev => prev + emojiData.emoji);
  };

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
    if (e.key === "Escape") {
      setEditingMessageId(null);
      setDirectMsgText("");
      setShowEmojiPicker(false);
    }
  }, [handleSendMessage]);

  useEffect(() => {
    const close = () => setOpenMenuId(null);
    if (openMenuId) document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [openMenuId]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // ── Date Grouping ────────────────────────────────────────────────────────
  const formatMessageDate = (d) => {
    const date = new Date(d);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
  };

  const groupedMessages = useMemo(() => {
    const g = {};
    const seenIds = new Set();
    directMessages.forEach(m => {
      const mid = m._id?.toString();
      if (mid && !mid.startsWith("temp_")) {
        if (seenIds.has(mid)) return;
        seenIds.add(mid);
      }
      const k = formatMessageDate(m.createdAt);
      if (!g[k]) g[k] = [];
      g[k].push(m);
    });
    return g;
  }, [directMessages]);

  // ── Filtered Contacts ────────────────────────────────────────────────────
  const displayList = useMemo(() => {
    const term = directSearchTerm.toLowerCase();
    let pool = [];

    if (activeTab === "all") {
      const chatUserIds = new Set(chatList.map(c => c._id?.toString()));
      const remainingContacts = contacts.filter(c => !chatUserIds.has(c._id?.toString()));
      pool = [...chatList, ...remainingContacts];
    } else if (activeTab === "management") {
      pool = contacts.filter(c => c.role === "manager" || c.role === "admin");
    } else if (activeTab === "colleagues") {
      pool = contacts.filter(c => c.role === "employee");
    }

    if (term) {
      pool = pool.filter(e =>
        e.name?.toLowerCase().includes(term) ||
        e.employeeId?.toLowerCase().includes(term) ||
        e.department?.toLowerCase().includes(term) ||
        e.positionName?.toLowerCase().includes(term)
      );
    }

    return [...pool].sort((a, b) => new Date(b.lastMessageTime || 0) - new Date(a.lastMessageTime || 0));
  }, [directSearchTerm, activeTab, chatList, contacts]);

  // ── Filtered Groups ──────────────────────────────────────────────────────
  const displayGroups = useMemo(() => {
    const seen = new Set();
    const uniqueGroups = groups.filter(g => {
      const id = g._id ? g._id.toString() : null;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    const term = directSearchTerm.toLowerCase();
    if (!term) return uniqueGroups;
    return uniqueGroups.filter(g =>
      g.name?.toLowerCase().includes(term) ||
      g.description?.toLowerCase().includes(term)
    );
  }, [groups, directSearchTerm]);

  const activeGroupTypingUsers = useMemo(() => {
    const gid = selectedGroup?._id?.toString();
    return gid ? (groupTypingUsers[gid] || {}) : {};
  }, [groupTypingUsers, selectedGroup]);

  const isActiveChatTyping = useMemo(() => {
    if (selectedChatUser) {
      return typingUsers.has(selectedChatUser._id?.toString());
    }
    if (selectedGroup) {
      return Object.keys(activeGroupTypingUsers).length > 0;
    }
    return false;
  }, [selectedChatUser, selectedGroup, typingUsers, activeGroupTypingUsers]);

  useEffect(() => {
    if (!isActiveChatTyping || !chatContainerRef.current) return;
    const el = chatContainerRef.current;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distFromBottom < 140) {
      setTimeout(() => directChatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }, [isActiveChatTyping]);

  // ── Filtered Modal Contacts for New Group ────────────────────────────────
  const modalContacts = useMemo(() => {
    const term = groupSearchTerm.toLowerCase();
    if (!term) return contacts;
    return contacts.filter(c =>
      c.name?.toLowerCase().includes(term) ||
      c.employeeId?.toLowerCase().includes(term) ||
      c.department?.toLowerCase().includes(term)
    );
  }, [contacts, groupSearchTerm]);

  // ── Filtered Contacts for Adding to Existing Group ────────────────────────
  const addMemberFilteredContacts = useMemo(() => {
    if (!selectedGroup) return [];
    const existingMemberIds = new Set(
      (selectedGroup.members || []).map(m => (m.userId?._id || m.userId)?.toString())
    );
    const nonMembers = contacts.filter(c => !existingMemberIds.has(c._id?.toString()));
    const term = addMemberSearchTerm.toLowerCase();
    if (!term) return nonMembers;
    return nonMembers.filter(c =>
      c.name?.toLowerCase().includes(term) ||
      c.employeeId?.toLowerCase().includes(term) ||
      c.department?.toLowerCase().includes(term)
    );
  }, [contacts, selectedGroup, addMemberSearchTerm]);

  // Total unread for groups
  const totalGroupUnread = useMemo(() => {
    return groups.reduce((acc, g) => acc + (g.unreadCount || 0), 0);
  }, [groups]);

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex w-full h-full min-h-[580px] bg-white font-sans overflow-hidden rounded-2xl md:rounded-3xl border border-slate-200/80 shadow-sm relative z-0">
      <Toaster position="top-right" toastOptions={{ style: { background: "#1e293b", color: "#fff", fontSize: "12px", padding: "8px 16px" } }} />

      {/* ── SIDEBAR ─────────────────────────────────────────────────────── */}
      <div className={`${isSidebarOpen ? "w-full md:w-80 flex" : "hidden md:flex md:w-80"} flex-col border-r border-slate-200 bg-white h-full z-50 transition-all duration-300 overflow-hidden`}>
        {/* Header with Title and Mode Switcher */}
        <div className="p-4 bg-white border-b border-slate-100 text-slate-900 flex-shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[#E2E8F0] border border-slate-300/70 rounded-xl flex items-center justify-center">
                <FaComments className="text-[#334155]" size={18} />
              </div>
              <div>
                <h2 className="font-black text-lg tracking-tight text-slate-900">ChatHub</h2>
                <p className="text-[10px] font-bold text-[#334155] uppercase tracking-widest flex items-center gap-1.5">
                  <span className={`inline-block w-2 h-2 rounded-full ${socketConnected ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
                  {socketConnected ? "Connected" : "Syncing"}
                </p>
              </div>
            </div>

            {/* Top Create Group shortcut if in groups mode */}
            {chatMode === "groups" && (
              <button
                onClick={() => setIsGroupModalOpen(true)}
                className="bg-[#E2E8F0]/80 hover:bg-[#E2E8F0] text-[#334155] border border-slate-300 p-2 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                title="Create New Group"
              >
                <FaPlus size={12} />
                <span>New</span>
              </button>
            )}
          </div>

          {/* Primary Mode Toggle: Direct Messages vs Teams/Groups */}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-center mb-3">
            <button
              onClick={() => setChatMode("direct")}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                chatMode === "direct" ? "bg-white text-[#334155] shadow-xs font-black" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <FaComments size={13} />
              <span>Direct</span>
              {totalUnreadCount > 0 && (
                <span className="ml-1 bg-red-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                  {totalUnreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setChatMode("groups")}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                chatMode === "groups" ? "bg-white text-[#334155] shadow-xs font-black" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <FaUserFriends size={13} />
              <span>Teams</span>
              {totalGroupUnread > 0 && (
                <span className="ml-1 bg-red-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                  {totalGroupUnread}
                </span>
              )}
            </button>
          </div>

          {/* Search bar */}
          <div className="relative group mb-2">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#334155] transition-colors" size={13} />
            <input
              className="w-full pl-9 pr-4 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-xs outline-none placeholder:text-slate-400 text-slate-800 focus:bg-white focus:border-[#334155] focus:ring-1 focus:ring-slate-200 transition-all"
              placeholder={chatMode === "direct" ? "Search colleagues..." : "Search teams & groups..."}
              value={directSearchTerm}
              onChange={e => setDirectSearchTerm(e.target.value)}
            />
            {directSearchTerm && (
              <button onClick={() => setDirectSearchTerm("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer">
                <FaTimes size={11} />
              </button>
            )}
          </div>

          {/* Secondary Sub-tabs for Direct Mode */}
          {chatMode === "direct" && (
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl text-center">
              <button
                onClick={() => setActiveTab("all")}
                className={`py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                  activeTab === "all" ? "bg-[#E2E8F0] text-[#334155] shadow-2xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setActiveTab("management")}
                className={`py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                  activeTab === "management" ? "bg-[#E2E8F0] text-[#334155] shadow-2xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Manager/Admin
              </button>
              <button
                onClick={() => setActiveTab("colleagues")}
                className={`py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                  activeTab === "colleagues" ? "bg-[#E2E8F0] text-[#334155] shadow-2xs font-extrabold" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Employees
              </button>
            </div>
          )}
        </div>

        {/* List Body */}
        <div ref={sidebarContainerRef} className="flex-1 overflow-y-auto custom-scrollbar" style={{ minHeight: 0 }}>
          <div className="px-2.5 py-2">
            {chatMode === "direct" ? (
              // ── DIRECT CHATS LIST ──
              isListLoading ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2 py-10">
                  <FaSpinner className="animate-spin text-blue-600" size={20} />
                  <span className="text-xs font-semibold uppercase tracking-widest">Loading contacts...</span>
                </div>
              ) : displayList.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-center py-10">
                  <FaUsers className="text-slate-300 mb-2" size={32} />
                  <p className="text-sm font-bold text-slate-600">
                    {directSearchTerm ? "No colleagues found" : "No conversations yet"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {directSearchTerm ? "Try a different name" : "Search to connect with anyone in your company"}
                  </p>
                </div>
              ) : (
                displayList.map(emp => {
                  const isActive = selectedChatUser && sameId(selectedChatUser._id, emp._id);
                  const isOnline = onlineUserIds.has(emp._id?.toString());

                  return (
                    <div
                      key={emp._id}
                      onClick={() => handleUserSwitch(emp)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl cursor-pointer mb-1.5 transition-all duration-200 ${
                        isActive
                          ? "bg-[#E2E8F0]/80 border border-[#334155]/35 text-slate-900 shadow-2xs"
                          : "hover:bg-slate-50 border border-transparent hover:border-slate-100"
                      } ${isSwitchingUser ? "pointer-events-none opacity-70" : ""}`}
                    >
                      {/* Avatar with WhatsApp Online Badge */}
                      <div className="relative flex-shrink-0">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm overflow-hidden ${
                            isActive
                              ? "bg-[#334155]/15 border border-[#334155]/35 text-[#334155]"
                              : "bg-[#E2E8F0] text-[#334155] border border-slate-300/70"
                          }`}
                        >
                          {getAvatarImage(emp) ? (
                            <img
                              src={getAvatarImage(emp)}
                              alt={emp.name || "User"}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                if (e.currentTarget.nextElementSibling) {
                                  e.currentTarget.nextElementSibling.style.display = "flex";
                                }
                              }}
                            />
                          ) : null}
                          <span className={getAvatarImage(emp) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                            {getInitials(emp)}
                          </span>
                        </div>
                        {/* Glowing Presence Dot */}
                        {isOnline ? (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full shadow-sm ring-1 ring-emerald-400"
                            title="Online"
                          />
                        ) : (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-slate-300 border-2 border-white rounded-full shadow-xs"
                            title="Offline"
                          />
                        )}
                      </div>

                      {/* Content Info */}
                      <div className="flex-1 overflow-hidden min-w-0">
                        <div className="flex justify-between items-center mb-0.5">
                          <div className="flex items-center gap-1.5 truncate">
                            <p className={`text-sm font-bold truncate ${isActive ? "text-slate-900 font-black" : "text-slate-800"}`}>
                              {emp.name}
                            </p>
                          </div>
                          <span className={`text-[10px] font-medium flex-shrink-0 ml-1 ${isActive ? "text-[#334155] font-bold" : "text-slate-400"}`}>
                            {emp.lastMessageTime ? formatTimeWithAmPm(emp.lastMessageTime) : ""}
                          </span>
                        </div>
                        <p className={`text-xs truncate font-medium ${isActive ? "text-[#334155]/85" : "text-slate-500"}`}>
                          {typingUsers.has(emp._id?.toString()) ? (
                            <span className="text-[#334155] font-bold italic animate-pulse">typing...</span>
                          ) : (
                            emp.lastMessage || getEmployeeRole(emp) || emp.department || emp.employeeId || "Start connecting"
                          )}
                        </p>
                      </div>

                      {/* Unread Pill */}
                      {(emp.unreadCount || 0) > 0 && !isActive && (
                        <span className="bg-[#334155] text-white text-xs font-black px-2 py-0.5 rounded-full flex-shrink-0 shadow-sm">
                          {emp.unreadCount > 9 ? "9+" : emp.unreadCount}
                        </span>
                      )}
                    </div>
                  );
                })
              )
            ) : (
              // ── GROUPS (TEAMS) LIST ──
              <div className="space-y-1.5">
                <button
                  onClick={() => setIsGroupModalOpen(true)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[#334155] border border-slate-300/80 rounded-2xl font-bold text-xs transition-all shadow-xs mb-3"
                >
                  <FaPlus size={12} />
                  <span>Create New Team / Group</span>
                </button>

                {displayGroups.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-slate-400 p-4 text-center py-10">
                    <FaUserFriends className="text-slate-300 mb-2" size={32} />
                    <p className="text-sm font-bold text-slate-600">No teams or groups yet</p>
                    <p className="text-xs text-slate-400 mt-1">Create a group to collaborate with your team</p>
                  </div>
                ) : (
                  displayGroups.map(grp => {
                    const isActive = selectedGroup && sameId(selectedGroup._id, grp._id);
                    return (
                      <div
                        key={grp._id}
                        onClick={() => handleGroupSwitch(grp)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl cursor-pointer mb-1.5 transition-all duration-200 ${
                          isActive
                            ? "bg-[#E2E8F0]/80 border border-[#334155]/35 text-slate-900 shadow-2xs"
                            : "hover:bg-slate-50 border border-transparent hover:border-slate-100"
                        } ${isSwitchingUser ? "pointer-events-none opacity-70" : ""}`}
                      >
                        {/* Group Avatar */}
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm flex-shrink-0 ${
                            isActive
                              ? "bg-[#334155]/15 border border-[#334155]/35 text-[#334155]"
                              : "bg-[#E2E8F0] text-[#334155] border border-slate-300/70"
                          }`}
                        >
                          {getInitials(grp?.name, "G")}
                        </div>

                        {/* Content Info */}
                        <div className="flex-1 overflow-hidden min-w-0">
                          <div className="flex justify-between items-center mb-0.5">
                            <div className="flex items-center gap-1.5 truncate">
                              <p className={`text-sm font-bold truncate ${isActive ? "text-slate-900 font-black" : "text-slate-800"}`}>
                                {grp.name}
                              </p>
                              <span className="text-[9px] font-black px-1.5 py-0.2 rounded-full uppercase bg-[#E2E8F0] text-[#334155]">
                                Group
                              </span>
                            </div>
                            <span className={`text-[10px] font-medium flex-shrink-0 ml-1 ${isActive ? "text-[#334155] font-bold" : "text-slate-400"}`}>
                              {grp.lastMessage?.timestamp ? formatTimeWithAmPm(grp.lastMessage.timestamp) : ""}
                            </span>
                          </div>
                          <p className={`text-xs truncate font-medium ${isActive ? "text-[#334155]/85" : "text-slate-500"}`}>
                            {(() => {
                              const grpTypers = Object.values(groupTypingUsers[grp._id?.toString()] || {});
                              if (grpTypers.length > 0) {
                                return (
                                  <span className="text-[#334155] font-bold italic animate-pulse">
                                    {grpTypers.join(", ")} {grpTypers.length === 1 ? "is" : "are"} typing...
                                  </span>
                                );
                              }
                              if (!grp.lastMessage?.text) return `${grp.members?.length || 0} members`;
                              const isSystemMsg = grp.lastMessage.senderName === "System" || grp.lastMessage.isSystem || grp.lastMessage.systemAction;
                              if (isSystemMsg) {
                                return formatSystemActionText(grp.lastMessage, currentUserId, user?.name);
                              }
                              const senderPrefix = grp.lastMessage.senderName ? grp.lastMessage.senderName.split(' ')[0] + ': ' : '';
                              return `${senderPrefix}${grp.lastMessage.text}`;
                            })()}
                          </p>
                        </div>

                        {/* Unread Pill */}
                        {(grp.unreadCount || 0) > 0 && !isActive && (
                          <span className="bg-[#334155] text-white text-xs font-black px-2 py-0.5 rounded-full flex-shrink-0 shadow-sm">
                            {grp.unreadCount > 9 ? "9+" : grp.unreadCount}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── CHAT AREA ───────────────────────────────────────────────────── */}
      <div className={`${!isSidebarOpen ? "flex w-full" : "hidden md:flex flex-1"} flex-col h-full bg-[#F8FAFC] relative overflow-hidden`}>
        {selectedChatUser || selectedGroup ? (
          <>
            {/* Chat Top Header */}
            <header className="h-16 flex items-center justify-between px-4 md:px-6 border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-xs z-40 flex-shrink-0">
              <div className="flex items-center gap-3 md:gap-4 overflow-hidden">
                {/* Mobile Back Button */}
                <button
                  onClick={() => setIsSidebarOpen(true)}
                  className="md:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <FaArrowLeft size={16} />
                </button>

                {selectedChatUser ? (
                  // 1-on-1 Header Avatar (no redundant green badge; Online / Last Seen shown next to name)
                  <div className="relative flex-shrink-0">
                    <div className="w-10 h-10 md:w-11 md:h-11 bg-[#E2E8F0] text-[#334155] border border-slate-300/70 flex items-center justify-center rounded-2xl font-black text-base overflow-hidden">
                      {getAvatarImage(selectedChatUser) ? (
                        <img
                          src={getAvatarImage(selectedChatUser)}
                          alt={selectedChatUser.name || "User"}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                            if (e.currentTarget.nextElementSibling) {
                              e.currentTarget.nextElementSibling.style.display = "flex";
                            }
                          }}
                        />
                      ) : null}
                      <span className={getAvatarImage(selectedChatUser) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                        {getInitials(selectedChatUser)}
                      </span>
                    </div>
                  </div>
                ) : (
                  // Group Header Avatar
                  <div className="w-10 h-10 md:w-11 md:h-11 bg-gradient-to-br from-[#334155] to-slate-800 text-white flex items-center justify-center rounded-2xl font-black text-base shadow-sm flex-shrink-0">
                    {getInitials(selectedGroup?.name, "G")}
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h3 className="text-sm md:text-base font-black text-slate-800 truncate leading-tight">
                      {selectedChatUser ? selectedChatUser.name : selectedGroup?.name}
                    </h3>
                    {selectedGroup && (
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full uppercase bg-[#E2E8F0] text-[#334155]">
                        {selectedGroup.members?.length || 0} members
                      </span>
                    )}
                  </div>

                  {/* Presence / WhatsApp-style Last Seen / Typing status */}
                  <div className="flex items-center gap-2">
                    {selectedChatUser ? (
                      typingUsers.has(selectedChatUser._id?.toString()) ? (
                        <span className="text-xs text-[#334155] font-bold italic tracking-wide animate-pulse">typing...</span>
                      ) : onlineUserIds.has(selectedChatUser._id?.toString()) ? (
                        <span className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Online
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 truncate">
                          {formatLastSeen(selectedChatUser.lastSeen || selectedChatUser.lastMessageTime || selectedChatUser.updatedAt)}
                        </span>
                      )
                    ) : (
                      Object.keys(activeGroupTypingUsers).length > 0 ? (
                        <span className="text-xs text-[#334155] font-bold italic tracking-wide animate-pulse">
                          {Object.values(activeGroupTypingUsers).join(", ")} {Object.keys(activeGroupTypingUsers).length === 1 ? "is" : "are"} typing...
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 truncate">
                          {selectedGroup?.members?.map(m => m.user?.name?.split(' ')[0] || "Member").slice(0, 4).join(", ")}
                          {(selectedGroup?.members?.length || 0) > 4 ? ` +${selectedGroup.members.length - 4} more` : ""}
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="relative flex items-center gap-2" ref={headerMenuRef}>
                <button
                  onClick={() => setIsHeaderMenuOpen(prev => !prev)}
                  className={`p-2 rounded-xl transition-all ${
                    isHeaderMenuOpen
                      ? "text-[#334155] bg-[#E2E8F0]"
                      : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  }`}
                  title="Options"
                >
                  <FaEllipsisH size={16} />
                </button>

                {isHeaderMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-1.5 z-50 animate-in fade-in duration-150">
                    {selectedGroup ? (
                      <>
                        <button
                          onClick={() => {
                            setIsHeaderMenuOpen(false);
                            setIsGroupInfoModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                        >
                          <FaUserFriends className="text-[#334155]" size={14} />
                          <span>Group Info & Members</span>
                        </button>
                        <button
                          onClick={() => {
                            setIsHeaderMenuOpen(false);
                            setAddMemberIds(new Set());
                            setAddMemberSearchTerm("");
                            setIsAddMemberModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                        >
                          <FaUserPlus className="text-[#334155]" size={14} />
                          <span>Add Member</span>
                        </button>
                        <button
                          onClick={openInChatSearch}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                        >
                          <FaSearch className="text-[#334155]" size={13} />
                          <span>Search</span>
                        </button>
                        <button
                          onClick={() => {
                            setIsHeaderMenuOpen(false);
                            handleClearGroupChat();
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                        >
                          <FaEraser className="text-amber-500" size={13} />
                          <span>Clear Chat</span>
                        </button>
                        {isSelectedGroupAdmin ? (
                          <button
                            onClick={() => {
                              setIsHeaderMenuOpen(false);
                              handleDeleteGroup(selectedGroup._id);
                            }}
                            className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                          >
                            <FaTrash className="text-red-500" size={12} />
                            <span>Delete Group</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setIsHeaderMenuOpen(false);
                              handleLeaveGroup(selectedGroup._id);
                            }}
                            className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                          >
                            <FaSignOutAlt className="text-rose-500" size={12} />
                            <span>Leave Group</span>
                          </button>
                        )}
                      </>
                    ) : selectedChatUser ? (
                      <>
                        <button
                          onClick={() => {
                            setIsHeaderMenuOpen(false);
                            setIsDirectProfileModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                        >
                          <FaUsers className="text-blue-600" size={14} />
                          <span>View Contact Info</span>
                        </button>
                        <button
                          onClick={openInChatSearch}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                        >
                          <FaSearch className="text-[#334155]" size={13} />
                          <span>Search</span>
                        </button>
                        <button
                          onClick={() => {
                            setIsHeaderMenuOpen(false);
                            handleClearDirectChat();
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                        >
                          <FaEraser className="text-amber-500" size={13} />
                          <span>Clear Chat</span>
                        </button>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            </header>

            {/* In-Chat Search Bar */}
            {isInChatSearchOpen && (
              <div className="px-4 md:px-6 py-2.5 bg-white border-b border-slate-200/90 flex items-center gap-2.5 flex-shrink-0 animate-slide-up">
                <div className="relative flex-1 flex items-center">
                  <FaSearch className="absolute left-3 text-slate-400" size={12} />
                  <input
                    ref={inChatSearchInputRef}
                    type="text"
                    value={inChatSearchQuery}
                    onChange={(e) => setInChatSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        stepInChatSearch(e.shiftKey ? 1 : -1);
                      } else if (e.key === "Escape") {
                        closeInChatSearch();
                      }
                    }}
                    placeholder="Search messages in this chat..."
                    className="w-full pl-8 pr-20 py-1.5 bg-[#F8FAFC] border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#334155]"
                  />
                  {inChatSearchQuery.trim() && (
                    <span className="absolute right-3 text-[11px] font-semibold text-slate-500">
                      {inChatSearchMatches.length > 0
                        ? `${inChatMatchIdx + 1} of ${inChatSearchMatches.length}`
                        : "0 results"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => stepInChatSearch(-1)}
                    disabled={inChatSearchMatches.length === 0}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#334155] disabled:opacity-35 cursor-pointer"
                    title="Previous (older) match"
                  >
                    <FaChevronUp size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepInChatSearch(1)}
                    disabled={inChatSearchMatches.length === 0}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#334155] disabled:opacity-35 cursor-pointer"
                    title="Next (newer) match"
                  >
                    <FaChevronDown size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={closeInChatSearch}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                    title="Close search"
                  >
                    <FaTimes size={13} />
                  </button>
                </div>
              </div>
            )}

            {/* Pinned Message Banner */}
            {latestPinnedMessage && (
              <div
                onClick={() => scrollToMessage(latestPinnedMessage._id)}
                className="px-4 md:px-6 py-2 bg-[#E2E8F0]/75 border-b border-slate-200/90 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#E2E8F0] transition-colors flex-shrink-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-6 h-6 rounded-lg bg-[#334155] text-white flex items-center justify-center flex-shrink-0">
                    <FaThumbtack size={10} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#334155]">
                      Pinned message
                    </p>
                    <p className="text-xs text-slate-700 truncate">
                      {latestPinnedMessage.message?.trim() || getAttachmentLabel(latestPinnedMessage.attachments || []) || "Attachment"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinMessage(latestPinnedMessage);
                  }}
                  className="text-[11px] font-bold text-[#334155] hover:text-slate-900 px-2.5 py-1 rounded-lg hover:bg-white/80 transition-colors flex-shrink-0 cursor-pointer"
                  title="Unpin message"
                >
                  Unpin
                </button>
              </div>
            )}

            {/* Chat Messages Body */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto chat-bubbles-wallpaper custom-scrollbar p-3 md:p-6" style={{ minHeight: 0 }}>
              {isSwitchingUser || isChatLoading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <div className="w-10 h-10 border-4 border-slate-200 border-t-[#334155] rounded-full animate-spin" />
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest">
                    {isSwitchingUser ? "Loading chat..." : "Syncing history"}
                  </p>
                </div>
              ) : directMessages.length === 0 && !isActiveChatTyping ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8 text-center">
                  <div className="w-16 h-16 bg-white rounded-3xl flex items-center justify-center mb-4 shadow-sm border border-slate-200">
                    <FaComments className="text-[#334155]" size={26} />
                  </div>
                  <h3 className="text-base font-black text-slate-800 mb-1">
                    {selectedChatUser ? "Direct Conversation" : `Welcome to ${selectedGroup?.name}`}
                  </h3>
                  <p className="text-xs font-medium text-slate-400 max-w-xs">
                    {selectedChatUser
                      ? `Say hello to ${selectedChatUser.name.split(' ')[0]} to start connecting.`
                      : "Start exchanging ideas, files, and project updates with the team."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(groupedMessages).map(([date, msgs]) => (
                    <div key={date} className="space-y-3">
                      {/* Date Divider */}
                      <div className="flex justify-center py-2">
                        <span className="bg-[#E2E8F0]/80 text-[#334155] text-[10px] font-black px-3.5 py-1 rounded-full uppercase tracking-wider shadow-xs border border-slate-300/60">
                          {date}
                        </span>
                      </div>

                      {msgs.map((msg, index) => {
                        const isMe = sameId(msg.sender?._id ?? msg.sender, currentUserId);
                        const isMenuOpen = openMenuId === msg._id;
                        const openUpward = index >= msgs.length - 2 && msgs.length > 2;
                        const isPending = msg.isPending || msg.isSending;
                        const reactions = msg.reactions || [];
                        const isDeleted = msg.deletedForMe || msg.deletedForEveryone;
                        const isSystem = msg.isSystem || msg.messageType === "system" || msg.senderName === "System" || msg.systemAction;

                        if (isSystem) {
                          const displayText = formatSystemActionText(msg, currentUserId, user?.name);
                          return (
                            <div key={msg._id || index} className="flex justify-center my-2.5 w-full">
                              <div className="bg-slate-100/95 text-slate-600 text-xs font-semibold px-4 py-1.5 rounded-full shadow-xs border border-slate-200/80 inline-flex items-center gap-2 max-w-[85%] text-center">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 flex-shrink-0" />
                                <span>{displayText}</span>
                                <span className="text-[10px] text-slate-400 font-normal ml-0.5">
                                  {formatTimeWithAmPm(msg.createdAt)}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        const canSelectThis = Boolean(
                          selectionAction &&
                          !isPending &&
                          ((selectionAction === "forward" || selectionAction === "share") ? !isDeleted : !msg.deletedForMe)
                        );
                        const isMsgSelected = Boolean(msg._id && selectedMsgIds.has(msg._id.toString()));

                        return (
                          <div
                            id={msg._id ? `msg-${msg._id}` : undefined}
                            key={msg._id || index}
                            onClick={canSelectThis ? () => toggleSelectMessage(msg) : undefined}
                            className={`flex w-full items-center gap-2.5 group/msg rounded-xl transition-colors ${
                              selectionAction ? "" : isMe ? "justify-end" : "justify-start"
                            } ${
                              canSelectThis ? "cursor-pointer px-2 py-0.5 hover:bg-[#E2E8F0]/35" : ""
                            } ${isMsgSelected ? "bg-[#E2E8F0]/60" : ""}`}
                          >
                            {selectionAction && (
                              <div className="w-6 flex-shrink-0 flex items-center justify-center">
                                {canSelectThis ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleSelectMessage(msg);
                                    }}
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                                      isMsgSelected
                                        ? "bg-[#334155] border-[#334155] text-white shadow-2xs"
                                        : "border-slate-400 bg-white hover:border-[#334155]"
                                    }`}
                                    aria-label={isMsgSelected ? "Deselect message" : "Select message"}
                                  >
                                    {isMsgSelected && <FaCheck size={9} />}
                                  </button>
                                ) : null}
                              </div>
                            )}
                            <div className={`max-w-[85%] md:max-w-[70%] relative ${isMe ? "ml-auto" : ""} ${selectionAction ? "pointer-events-none" : ""}`}>
                              <div className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                                {/* Sender name & role in Group chats */}
                                {!isMe && selectedGroup && (
                                  <div className="flex items-center gap-1.5 mb-1 ml-1">
                                    <span className="text-[11px] font-bold text-slate-700">
                                      {msg.sender?.name || "Colleague"}
                                    </span>
                                    {msg.senderModel === "Admin" || msg.sender?.role === "admin" ? (
                                      <span className="text-[8px] font-black px-1.5 py-0.2 rounded uppercase bg-purple-100 text-purple-700">
                                        Admin
                                      </span>
                                    ) : msg.senderModel === "SupportAdmin" || msg.sender?.role === "manager" ? (
                                      <span className="text-[8px] font-black px-1.5 py-0.2 rounded uppercase bg-emerald-100 text-emerald-700">
                                        Manager
                                      </span>
                                    ) : null}
                                  </div>
                                )}

                                <div className="relative group/bubble">
                                  {/* WhatsApp-Style Hover Reaction Picker Bar */}
                                  {!selectionAction && !isPending && !isDeleted && (
                                    <div
                                      ref={reactionPickerMsgId === msg._id ? reactionPickerRef : null}
                                      className={`absolute -top-9 ${
                                        isMe ? "right-2" : "left-2"
                                      } ${
                                        reactionPickerMsgId === msg._id
                                          ? "flex z-40"
                                          : "hidden group-hover/bubble:flex z-30"
                                      } items-center gap-1 bg-white border border-slate-200/90 shadow-lg rounded-full px-2 py-1 transition-all animate-slide-up`}
                                    >
                                      {QUICK_REACTIONS.map(emoji => (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => {
                                            handleToggleReaction(msg._id, emoji);
                                            setReactionPickerMsgId(null);
                                          }}
                                          className="text-base hover:scale-130 transition-transform px-1 py-0.5 rounded-full hover:bg-slate-100 cursor-pointer"
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setReactionPickerMsgId(prev => (prev === msg._id ? null : msg._id));
                                        }}
                                        className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                                          reactionPickerMsgId === msg._id
                                            ? "bg-blue-100 text-blue-600"
                                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                        }`}
                                        title="More reactions"
                                      >
                                        <FaPlus size={11} />
                                      </button>

                                      {reactionPickerMsgId === msg._id && (
                                        <div
                                          className={`absolute ${
                                            index < 2 ? "top-10" : "bottom-10"
                                          } ${isMe ? "right-0" : "left-0"} z-50 shadow-2xl rounded-2xl overflow-hidden border border-slate-200 bg-white`}
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <EmojiPicker
                                            onEmojiClick={(emojiData) => {
                                              handleToggleReaction(msg._id, emojiData.emoji);
                                              setReactionPickerMsgId(null);
                                            }}
                                            width={typeof window !== "undefined" && window.innerWidth < 768 ? 270 : 320}
                                            height={360}
                                            searchDisabled={false}
                                            skinTonesDisabled={true}
                                            previewConfig={{ showPreview: false }}
                                          />
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Bubble Body */}
                                  {isDeleted ? (
                                    <div
                                      className={`px-4 py-2.5 rounded-2xl shadow-xs transition-all relative ${
                                        isMe
                                          ? "bg-slate-100/90 text-slate-500 border border-slate-200/80 rounded-tr-none italic"
                                          : "bg-slate-100/90 text-slate-500 border border-slate-200/80 rounded-tl-none italic"
                                      }`}
                                    >
                                      <p className="text-xs font-medium flex items-center gap-1.5 select-none">
                                        <FaTrash className="text-slate-400 flex-shrink-0" size={10} />
                                        <span>
                                          {msg.deletedForMe
                                            ? "Deleted for you"
                                            : isMe
                                            ? "Deleted for everyone"
                                            : `${msg.deletedBy?.userName || "This person"} deleted this message`}
                                        </span>
                                      </p>
                                      <div className="flex items-center justify-end gap-1 mt-1 text-slate-400 not-italic">
                                        <span className="text-[10px] font-medium tracking-tight">
                                          {formatTimeWithAmPm(msg.createdAt)}
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <div
                                      className={`px-4 py-2.5 rounded-2xl shadow-xs transition-all relative ${
                                        isMe
                                          ? "bg-[#E2E8F0] text-slate-900 border border-slate-300/80 rounded-tr-none"
                                          : "bg-white text-slate-800 border border-slate-200/80 rounded-tl-none"
                                      } ${isPending ? "opacity-75" : ""} ${
                                        highlightedMsgId && sameId(highlightedMsgId, msg._id)
                                          ? "ring-2 ring-[#334155]/45 shadow-md"
                                          : ""
                                      }`}
                                    >
                                      {/* Forwarded Indicator */}
                                      {msg.isForwarded && (
                                        <div className="flex items-center gap-1 text-[10px] font-semibold italic text-slate-500 mb-1">
                                          <FaAngleDoubleRight size={9} />
                                          <span>Forwarded</span>
                                        </div>
                                      )}

                                      {/* Quoted Reply Block */}
                                      {msg.replyTo && (msg.replyTo.message || msg.replyTo.attachmentLabel || msg.replyTo.senderName) && (
                                        <button
                                          type="button"
                                          onClick={() => msg.replyTo.messageId && scrollToMessage(msg.replyTo.messageId)}
                                          className={`w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg border-l-2 border-[#334155] transition-colors cursor-pointer ${
                                            isMe
                                              ? "bg-white/75 hover:bg-white/95"
                                              : "bg-slate-100/90 hover:bg-slate-200/70"
                                          }`}
                                        >
                                          <p className="text-[10px] font-bold text-[#334155] truncate">
                                            {msg.replyTo.senderName || "Message"}
                                          </p>
                                          <p className="text-[11px] text-slate-600 truncate">
                                            {msg.replyTo.message || msg.replyTo.attachmentLabel || "Attachment"}
                                          </p>
                                        </button>
                                      )}

                                      {/* Text message */}
                                      {msg.message && (
                                        <p className="text-sm font-normal leading-relaxed whitespace-pre-wrap break-words">
                                          {renderSearchHighlightedText(msg.message)}
                                        </p>
                                      )}

                                      {/* Attachments rendering */}
                                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                                        <div className="space-y-2 mt-2">
                                          {msg.attachments.map((att, i) => (
                                            <div key={i} className="rounded-xl overflow-hidden">
                                              {isImageAttachment(att) ? (
                                                <a href={att.url} target="_blank" rel="noopener noreferrer">
                                                  <img
                                                    src={att.url}
                                                    alt={att.fileName || "attachment"}
                                                    className="max-h-60 rounded-xl object-cover hover:opacity-95 transition-opacity border border-black/10"
                                                  />
                                                </a>
                                              ) : isVideoAttachment(att) ? (
                                                <div className="rounded-xl overflow-hidden bg-black/90 border border-black/10 max-w-sm sm:max-w-md shadow-sm">
                                                  <video
                                                    src={att.url}
                                                    controls
                                                    preload="metadata"
                                                    playsInline
                                                    className="w-full max-h-72 rounded-t-xl bg-black"
                                                  >
                                                    Your browser does not support the video tag.
                                                  </video>
                                                  <div className="flex items-center justify-between px-3 py-1.5 text-[11px] text-white/90 bg-black/60">
                                                    <div className="flex items-center gap-1.5 truncate mr-2">
                                                      <FaVideo size={11} className="text-purple-400 flex-shrink-0" />
                                                      <span className="truncate font-medium">{att.fileName || "Video"}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 flex-shrink-0">
                                                      {att.fileSize > 0 && <span className="opacity-75">{formatFileSize(att.fileSize)}</span>}
                                                      <button
                                                        type="button"
                                                        onClick={() => handleDownloadAttachment(att, `${msg._id}-${i}`)}
                                                        disabled={downloadingAttachmentKey === `${msg._id}-${i}`}
                                                        className="text-white/80 hover:text-white p-1 transition-colors"
                                                        title="Download video"
                                                      >
                                                        {downloadingAttachmentKey === `${msg._id}-${i}` ? (
                                                          <FaSpinner size={11} className="animate-spin" />
                                                        ) : (
                                                          <FaDownload size={11} />
                                                        )}
                                                      </button>
                                                    </div>
                                                  </div>
                                                </div>
                                              ) : isAudioAttachment(att) ? (
                                                <VoiceNotePlayer
                                                  att={att}
                                                  isMe={isMe}
                                                  onDownload={() => handleDownloadAttachment(att, `${msg._id}-${i}`)}
                                                  isDownloading={downloadingAttachmentKey === `${msg._id}-${i}`}
                                                />
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => handleDownloadAttachment(att, `${msg._id}-${i}`)}
                                                  disabled={downloadingAttachmentKey === `${msg._id}-${i}`}
                                                  className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl transition-all cursor-pointer disabled:opacity-70 group ${
                                                    isMe
                                                      ? "bg-white/90 hover:bg-white text-slate-900 border border-slate-300/70"
                                                      : "bg-slate-100 hover:bg-slate-200 text-slate-800"
                                                  }`}
                                                >
                                                  {(() => {
                                                    const cfg = getFileIconConfig(att);
                                                    return (
                                                      <div className={`p-2.5 rounded-xl ${cfg.bg} text-white flex-shrink-0 shadow-xs flex items-center justify-center`}>
                                                        {cfg.icon}
                                                      </div>
                                                    );
                                                  })()}
                                                  <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                      <p className="text-xs font-bold truncate">{att.fileName || "Download Document"}</p>
                                                      {(() => {
                                                        const cfg = getFileIconConfig(att);
                                                        return (
                                                          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase flex-shrink-0 ${cfg.tagBg}`}>
                                                            {cfg.tag}
                                                          </span>
                                                        );
                                                      })()}
                                                    </div>
                                                    {att.fileSize > 0 && (
                                                      <p className={`text-[10px] mt-0.5 ${isMe ? "text-[#334155]/80" : "text-slate-500"}`}>
                                                        {formatFileSize(att.fileSize)}
                                                      </p>
                                                    )}
                                                  </div>
                                                  <div className={`p-1.5 rounded-lg transition-colors flex-shrink-0 ${
                                                    isMe ? "hover:bg-[#E2E8F0] text-[#334155]" : "hover:bg-slate-300 text-slate-600"
                                                  }`}>
                                                    {downloadingAttachmentKey === `${msg._id}-${i}` ? (
                                                      <FaSpinner size={13} className="animate-spin" />
                                                    ) : (
                                                      <FaDownload size={13} />
                                                    )}
                                                  </div>
                                                </button>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      )}

                                      {/* Timestamp & Double Ticks */}
                                      <div
                                        className={`flex items-center justify-end gap-1.5 mt-1.5 ${
                                          isMe ? "text-[#334155]/80" : "text-slate-400"
                                        }`}
                                      >
                                        {msg.isPinned && (
                                          <FaThumbtack
                                            size={9}
                                            className="opacity-70 flex-shrink-0"
                                            title="Pinned message"
                                          />
                                        )}
                                        {msg.isEdited && (
                                          <span className="text-[9px] font-bold uppercase tracking-tighter opacity-70">
                                            Edited ·
                                          </span>
                                        )}
                                        <span className="text-[10px] font-medium tracking-tight">
                                          {formatTimeWithAmPm(msg.createdAt)}
                                        </span>
                                        {isMe && (
                                          isPending ? (
                                            <div className="w-2.5 h-2.5 border border-slate-300 border-t-[#334155] rounded-full animate-spin" />
                                          ) : (
                                            <FaCheckDouble
                                              className={`text-[11px] ${
                                                msg.isRead ? "text-[#334155]" : "opacity-45"
                                              }`}
                                              title={msg.isRead ? "Read" : "Delivered"}
                                            />
                                          )
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {/* Emoji Reaction Badges Pill */}
                                  {reactions.length > 0 && !isDeleted && (
                                    <div
                                      className={`flex items-center gap-1 mt-1 flex-wrap ${
                                        isMe ? "justify-end" : "justify-start"
                                      }`}
                                    >
                                      {Object.entries(
                                        reactions.reduce((acc, r) => {
                                          acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                                          return acc;
                                        }, {})
                                      ).map(([emoji, count]) => {
                                        const myReaction = reactions.some(
                                          r => sameId(r.userId, currentUserId) && r.emoji === emoji
                                        );
                                        return (
                                          <button
                                            key={emoji}
                                            onClick={() => handleToggleReaction(msg._id, emoji)}
                                            className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border shadow-xs transition-transform active:scale-90 ${
                                              myReaction
                                                ? "bg-blue-50 border-blue-200 text-blue-700 font-bold"
                                                : "bg-white border-slate-200 text-slate-700 font-medium"
                                            }`}
                                            title={`${reactions.filter(r => r.emoji === emoji).map(r => r.userName).join(", ")}`}
                                          >
                                            <span>{emoji}</span>
                                            {count > 1 && <span>{count}</span>}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Context Menu for messages */}
                                  {!selectionAction && !isPending && !isDeleted && (
                                    <div className={`absolute top-1/2 ${isMe ? "-left-8" : "-right-8"} -translate-y-1/2 ${isMenuOpen ? "opacity-100 z-40" : "opacity-0 group-hover/bubble:opacity-100"} transition-all flex flex-col gap-1`}>
                                      <button
                                        onClick={e => {
                                          e.stopPropagation();
                                          setOpenMenuId(isMenuOpen ? null : msg._id);
                                        }}
                                        className="w-7 h-7 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 shadow-sm hover:text-blue-600 transition-all"
                                      >
                                        <FaEllipsisV size={9} />
                                      </button>
                                      {isMenuOpen && (
                                        <div
                                          className={`absolute ${isMe ? "right-8" : "left-8"} ${openUpward ? "bottom-0" : "top-0"} bg-white border border-slate-200 shadow-xl rounded-2xl py-1.5 z-50 w-40 animate-fade-in`}
                                          onClick={e => e.stopPropagation()}
                                        >
                                          {isMe && (
                                            <button
                                              onClick={() => openMessageInfo(msg)}
                                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                            >
                                              <FaInfoCircle size={10} className="text-slate-500" /> Message info
                                            </button>
                                          )}
                                          <button
                                            onClick={() => startReplying(msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                          >
                                            <FaReply size={10} className="text-slate-500" /> Reply
                                          </button>
                                          <button
                                            onClick={() => copyMessageText(msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                          >
                                            <FaCopy size={10} className="text-slate-500" /> Copy
                                          </button>
                                          <button
                                            onClick={() => startSelectionMode("forward", msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                          >
                                            <FaAngleDoubleRight size={10} className="text-slate-500" /> Forward
                                          </button>
                                          <button
                                            onClick={() => handlePinMenuClick(msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                          >
                                            <FaThumbtack size={10} className="text-slate-500" /> {msg.isPinned ? "Unpin" : "Pin"}
                                          </button>
                                          <button
                                            onClick={() => startSelectionMode("share", msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#334155] transition-colors whitespace-nowrap"
                                          >
                                            <FaShareSquare size={10} className="text-slate-500" /> Share
                                          </button>
                                          <div className="my-1 border-t border-slate-100" />
                                          {isMe && (
                                            <button
                                              onClick={() => startEditing(msg)}
                                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-bold text-[#334155] hover:bg-slate-50 transition-colors uppercase whitespace-nowrap"
                                            >
                                              <FaPen size={9} /> Edit
                                            </button>
                                          )}
                                          <button
                                            onClick={() => startSelectionMode("delete", msg)}
                                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[11px] font-bold text-red-600 hover:bg-red-50 transition-colors uppercase whitespace-nowrap"
                                          >
                                            <FaTrash size={9} /> Delete
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  {isActiveChatTyping && (
                    <div className="flex w-full justify-start pt-1">
                      <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-none px-4 py-3 shadow-xs inline-flex items-center gap-1.5">
                        {selectedGroup && Object.keys(activeGroupTypingUsers).length > 0 && (
                          <span className="text-[11px] font-semibold text-slate-500 mr-1.5">
                            {Object.values(activeGroupTypingUsers).join(", ")}
                          </span>
                        )}
                        <span className="w-2 h-2 rounded-full bg-[#334155]/70 animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-2 h-2 rounded-full bg-[#334155]/70 animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-2 h-2 rounded-full bg-[#334155]/70 animate-bounce" />
                      </div>
                    </div>
                  )}
                  <div ref={directChatEndRef} />
                </div>
              )}
            </div>

            {/* Chat Footer with Input Bar & Attachments */}
            <footer className="p-3 md:p-4 bg-white border-t border-slate-200/80 shadow-xs flex-shrink-0">
              {selectionAction ? (
                <div className="max-w-4xl mx-auto flex items-center justify-between py-1.5 px-2 bg-[#F8FAFC] border border-slate-200 rounded-2xl animate-slide-up">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={cancelSelectionMode}
                      className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
                      title="Cancel selection"
                    >
                      <FaTimes size={14} />
                    </button>
                    <span className="text-sm font-bold text-slate-800">
                      {selectedMsgIds.size} selected
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectionAction === "forward" ? (
                      <button
                        type="button"
                        onClick={openForwardModalFromSelection}
                        disabled={selectedMsgIds.size === 0}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                          selectedMsgIds.size > 0
                            ? "bg-[#334155] hover:bg-slate-800 text-white shadow-sm cursor-pointer"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                        title="Forward selected messages"
                      >
                        <FaAngleDoubleRight size={12} />
                        <span>Forward</span>
                      </button>
                    ) : selectionAction === "share" ? (
                      <button
                        type="button"
                        onClick={executeShareSelectedMessages}
                        disabled={selectedMsgIds.size === 0 || isSharingMessages}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                          selectedMsgIds.size > 0 && !isSharingMessages
                            ? "bg-[#334155] hover:bg-slate-800 text-white shadow-sm cursor-pointer"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                        title="Share selected messages"
                      >
                        {isSharingMessages ? (
                          <>
                            <FaSpinner size={12} className="animate-spin" />
                            <span>Sharing...</span>
                          </>
                        ) : (
                          <>
                            <FaShareSquare size={12} />
                            <span>Share</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={openDeleteModalFromSelection}
                        disabled={selectedMsgIds.size === 0}
                        className={`p-2.5 px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                          selectedMsgIds.size > 0
                            ? "bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer"
                            : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                        title="Delete selected messages"
                      >
                        <FaTrash size={13} />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
              {/* Reply Quote Banner */}
              {!editingMessageId && replyToMsg && (
                <div className="max-w-4xl mx-auto mb-2 flex items-center justify-between gap-3 bg-[#E2E8F0]/75 px-3.5 py-2 rounded-xl border border-slate-300/70 border-l-4 border-l-[#334155] animate-slide-up">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="bg-[#334155] p-1.5 rounded-lg text-white flex-shrink-0">
                      <FaReply size={9} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#334155] truncate">
                        Replying to {sameId(replyToMsg.sender?._id ?? replyToMsg.sender, currentUserId) ? "yourself" : (replyToMsg.sender?.name || selectedChatUser?.name || "Colleague")}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {replyToMsg.message?.trim() || getAttachmentLabel(replyToMsg.attachments || []) || "Attachment"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyToMsg(null)}
                    className="p-1 rounded-full hover:bg-white text-slate-500 hover:text-slate-700 transition-colors flex-shrink-0 cursor-pointer"
                    title="Cancel reply"
                  >
                    <FaTimes size={12} />
                  </button>
                </div>
              )}

              {/* Editing Banner */}
              {editingMessageId && (
                <div className="max-w-4xl mx-auto mb-2 flex items-center justify-between bg-blue-50 px-3.5 py-2 rounded-xl border border-blue-200 animate-slide-up">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-blue-600 p-1.5 rounded-lg text-white">
                      <FaPen size={9} />
                    </div>
                    <span className="text-[11px] font-bold text-blue-900">Editing Message</span>
                  </div>
                  <button
                    onClick={() => { setEditingMessageId(null); setDirectMsgText(""); }}
                    className="p-1 rounded-full hover:bg-white text-blue-500 transition-colors"
                  >
                    <FaTimes size={12} />
                  </button>
                </div>
              )}

              {/* Attachment Previews */}
              {attachedFiles.length > 0 && (
                <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 overflow-x-auto py-1">
                  {attachedFiles.map((att, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-xl text-xs text-slate-700 shadow-xs"
                    >
                      {isVideoAttachment(att) ? (
                        <FaVideo size={11} className="text-purple-600 flex-shrink-0" />
                      ) : isAudioAttachment(att) ? (
                        <FaMusic size={11} className="text-[#334155] flex-shrink-0" />
                      ) : isImageAttachment(att) ? (
                        <FaImage size={11} className="text-blue-600 flex-shrink-0" />
                      ) : isArchiveAttachment(att) ? (
                        <FaFileArchive size={11} className="text-amber-600 flex-shrink-0" />
                      ) : isPresentationAttachment(att) ? (
                        <FaFilePowerpoint size={11} className="text-orange-600 flex-shrink-0" />
                      ) : isCodeOrDataAttachment(att) ? (
                        <FaFileCode size={11} className="text-indigo-600 flex-shrink-0" />
                      ) : (
                        <FaPaperclip size={11} className="text-slate-500 flex-shrink-0" />
                      )}
                      <span className="max-w-[150px] truncate font-medium">{att.fileName}</span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(i)}
                        className="text-slate-400 hover:text-red-500 ml-1 transition-colors"
                        title="Remove attachment"
                      >
                        <FaTimes size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Main Input Row */}
              <div className="max-w-4xl mx-auto flex items-end gap-2 bg-[#F8FAFC] rounded-2xl px-2 py-1.5 border border-slate-200 focus-within:bg-white focus-within:border-[#334155] focus-within:ring-2 focus-within:ring-slate-200 transition-all">
                {isRecording ? (
                  <div className="flex-1 flex items-center justify-between gap-3 px-3 py-2 bg-red-50 rounded-xl border border-red-200 animate-pulse">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping inline-block" />
                      <span className="text-xs font-bold text-red-600 uppercase tracking-wide">
                        Recording {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, "0")}
                      </span>
                      <span className="text-[11px] text-slate-500 hidden sm:inline">
                        (Speak into microphone...)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="p-1.5 px-2.5 rounded-lg text-slate-600 hover:text-red-600 hover:bg-red-100 transition-all text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        title="Cancel voice recording"
                      >
                        <FaTrash size={12} />
                        <span className="hidden sm:inline">Cancel</span>
                      </button>

                      <button
                        type="button"
                        onClick={stopAndSendRecording}
                        disabled={isUploadingVoice}
                        className="p-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer"
                        title="Send voice message"
                      >
                        {isUploadingVoice ? (
                          <FaSpinner className="animate-spin" size={12} />
                        ) : (
                          <FaPaperPlane size={12} />
                        )}
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Paperclip Button for File / Image / Video / Audio Attachments */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      className="hidden"
                      accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.rtf,.odt,.odp,.ods,.xls,.xlsx,.txt,.csv,.json,.xml,.log,.md,.sql,.zip,.rar,.7z,.tar,.gz"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingFile}
                      className="p-2.5 rounded-xl text-slate-500 hover:text-[#334155] hover:bg-white transition-all disabled:opacity-50 cursor-pointer"
                      title="Attach photo, video, audio, document, presentation, archive, or code/data file"
                    >
                      {isUploadingFile ? (
                        <FaSpinner className="animate-spin text-[#334155]" size={17} />
                      ) : (
                        <FaPaperclip size={17} />
                      )}
                    </button>

                    {/* Emoji Picker Button */}
                    <div className="relative">
                      {showEmojiPicker && (
                        <div className="absolute bottom-14 left-0 z-50 shadow-2xl rounded-2xl overflow-hidden border border-slate-200 animate-fade-in">
                          <EmojiPicker
                            onEmojiClick={handleEmojiClick}
                            width={window.innerWidth < 768 ? 280 : 330}
                            height={380}
                            searchDisabled={false}
                            skinTonesDisabled
                            previewConfig={{ showPreview: false }}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(v => !v)}
                        className={`p-2.5 rounded-xl transition-all cursor-pointer ${
                          showEmojiPicker
                            ? "bg-[#334155] text-white shadow-sm"
                            : "text-slate-500 hover:text-[#334155] hover:bg-white"
                        }`}
                        title="Insert emoji"
                      >
                        <FaSmile size={18} />
                      </button>
                    </div>

                    {/* Push-to-Talk / Voice Note Button */}
                    <button
                      type="button"
                      onClick={startRecording}
                      disabled={sendingMessage || isSwitchingUser || isChatLoading || isUploadingVoice}
                      className="p-2.5 rounded-xl text-slate-500 hover:text-red-500 hover:bg-red-50 transition-all disabled:opacity-50 cursor-pointer flex-shrink-0"
                      title="Record voice message (Push-to-talk)"
                    >
                      <FaMicrophone size={17} />
                    </button>

                    {/* Textarea Input */}
                    <textarea
                      ref={messageInputRef}
                      className="flex-1 bg-transparent outline-none resize-none text-sm py-2 px-2 text-slate-800 placeholder:text-slate-400 min-h-[40px] max-h-32"
                      rows={1}
                      placeholder={
                        selectedChatUser
                          ? `Message ${selectedChatUser.name.split(' ')[0]}...`
                          : `Message ${selectedGroup?.name}...`
                      }
                      value={directMsgText}
                      onChange={e => handleTyping(e.target.value)}
                      onKeyDown={handleKeyDown}
                      disabled={sendingMessage || isSwitchingUser || isChatLoading}
                    />

                    {/* Send Button */}
                    <button
                      type="button"
                      onClick={handleSendMessage}
                      disabled={
                        (!directMsgText.trim() && attachedFiles.length === 0) ||
                        sendingMessage ||
                        isSwitchingUser ||
                        isChatLoading
                      }
                      className={`px-4 sm:px-5 py-2 sm:py-2.5 rounded-full font-bold text-xs transition-all flex items-center justify-center gap-1.5 flex-shrink-0 ${
                        (directMsgText.trim() || attachedFiles.length > 0) &&
                        !sendingMessage &&
                        !isSwitchingUser &&
                        !isChatLoading
                          ? "bg-[#334155] hover:bg-slate-800 text-white shadow-sm active:scale-95 cursor-pointer"
                          : "bg-slate-200 text-slate-400 cursor-not-allowed"
                      }`}
                      title="Send message"
                    >
                      {sendingMessage ? (
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : editingMessageId ? (
                        <>
                          <FaCheck size={12} />
                          <span>Update</span>
                        </>
                      ) : (
                        <span>Send</span>
                      )}
                    </button>
                  </>
                )}
              </div>
                </>
              )}
            </footer>
          </>
        ) : (
          // Empty State
          <div className={`${!isSidebarOpen ? "flex" : "hidden md:flex"} flex-1 flex-col items-center justify-center bg-[#F8FAFC] h-full p-8`}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col items-center max-w-md text-center px-4"
            >
              {/* Overlapping Ivory Slate Chat Bubbles with Ambient Glow */}
              <div className="relative mb-6 flex items-center justify-center">
                <div className="absolute w-28 h-28 bg-slate-400/20 rounded-full blur-2xl pointer-events-none" />
                <svg
                  className="w-24 h-20 relative z-10 drop-shadow-xs"
                  viewBox="0 0 110 90"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  {/* Top-Left Bubble */}
                  <path
                    d="M48 12C30 12 16 23 16 36.5C16 41.8 18.5 46.7 22.8 50.5L18 62L31.5 58.6C36.3 60.1 42 61 48 61C66 61 80 50 80 36.5C80 23 66 12 48 12Z"
                    className="fill-[#E2E8F0]/90 stroke-[#334155]"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Bottom-Right Bubble (Overlapping) */}
                  <path
                    d="M64 28C48 28 35 37.5 35 49.5C35 61.5 48 71 64 71C69.3 71 74.3 70.3 78.8 69.2L91 73L87.5 61.5C91 58 93 53.8 93 49.5C93 37.5 80 28 64 28Z"
                    className="fill-white/95 stroke-[#334155]"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* Headline */}
              <h3 className="text-2xl md:text-3xl font-extrabold text-slate-800 tracking-tight mb-3">
                Great things start with a simple hello.
              </h3>

              {/* Subtitle */}
              <p className="text-sm text-slate-500 max-w-sm leading-relaxed font-normal">
                Share quick updates, exchange files, and make teamwork feel effortless.
              </p>

              <button
                onClick={() => setIsSidebarOpen(true)}
                className="md:hidden mt-8 w-full bg-[#334155] hover:bg-slate-800 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider shadow-md transition-colors"
              >
                Open Contacts & Teams
              </button>
            </motion.div>
          </div>
        )}
      </div>

      {/* ── CREATE GROUP MODAL (TEAMS STYLE) ─────────────────────────────── */}
      <AnimatePresence>
        {isGroupModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="p-5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                    <FaUserFriends size={18} />
                  </div>
                  <div>
                    <h3 className="font-black text-base">Create Team / Group</h3>
                    <p className="text-[11px] text-indigo-100 font-medium">Add members and start collaborating</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsGroupModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Design Team, Project Alpha, Support Hub"
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="What is this group for?"
                    value={newGroupDescription}
                    onChange={e => setNewGroupDescription(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Select Members ({newGroupMemberIds.size})
                    </label>
                    {newGroupMemberIds.size > 0 && (
                      <button
                        onClick={() => setNewGroupMemberIds(new Set())}
                        className="text-[11px] font-bold text-indigo-600 hover:underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  {/* Search members in modal */}
                  <div className="relative mb-2">
                    <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={12} />
                    <input
                      type="text"
                      placeholder="Filter members..."
                      value={groupSearchTerm}
                      onChange={e => setGroupSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-indigo-400"
                    />
                  </div>

                  {/* Member selection checklist */}
                  <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-2xl p-1.5 space-y-1 custom-scrollbar">
                    {modalContacts.length === 0 ? (
                      <p className="text-center text-xs text-slate-400 py-4">No colleagues found</p>
                    ) : (
                      modalContacts.map(c => {
                        const isChecked = newGroupMemberIds.has(c._id);
                        return (
                          <div
                            key={c._id}
                            onClick={() => toggleMemberSelection(c._id)}
                            className={`flex items-center justify-between p-2 rounded-xl cursor-pointer transition-colors ${
                              isChecked ? "bg-indigo-50 border border-indigo-200/60" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0 overflow-hidden">
                                {getAvatarImage(c) ? (
                                  <img
                                    src={getAvatarImage(c)}
                                    alt={c.name || "User"}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                      if (e.currentTarget.nextElementSibling) {
                                        e.currentTarget.nextElementSibling.style.display = "flex";
                                      }
                                    }}
                                  />
                                ) : null}
                                <span className={getAvatarImage(c) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                                  {getInitials(c)}
                                </span>
                              </div>
                              <div className="truncate">
                                <p className="text-xs font-bold text-slate-800 truncate">{c.name}</p>
                                <p className="text-[10px] text-slate-400 truncate">{getEmployeeRole(c) || c.department || c.employeeId}</p>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  onClick={() => setIsGroupModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateGroup}
                  disabled={creatingGroup || !newGroupName.trim() || newGroupMemberIds.size === 0}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-indigo-200 transition-all flex items-center gap-2"
                >
                  {creatingGroup ? (
                    <>
                      <FaSpinner className="animate-spin" size={12} />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Group</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── ADD MEMBER TO GROUP MODAL ───────────────────────── */}
        {isAddMemberModalOpen && selectedGroup && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden flex flex-col max-h-[85vh]"
            >
              {/* Modal Header */}
              <div className="p-5 bg-gradient-to-r from-[#334155] to-slate-800 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                    <FaUserPlus size={18} />
                  </div>
                  <div>
                    <h3 className="font-black text-base">Add Members</h3>
                    <p className="text-[11px] text-slate-200 font-medium">Add colleagues to {selectedGroup.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsAddMemberModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                {/* Search */}
                <div className="relative">
                  <FaSearch className="absolute left-3 top-2.5 text-slate-400" size={12} />
                  <input
                    type="text"
                    placeholder="Search colleagues to add..."
                    value={addMemberSearchTerm}
                    onChange={(e) => setAddMemberSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-[#F8FAFC] border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-[#334155] transition-all font-medium"
                  />
                </div>

                {/* Colleagues list */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Available Colleagues
                    </p>
                    <span className="text-[11px] font-bold text-[#334155]">
                      {addMemberIds.size} selected
                    </span>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-2xl p-1.5 space-y-1 custom-scrollbar">
                    {addMemberFilteredContacts.length === 0 ? (
                      <p className="text-center text-xs text-slate-400 py-6">
                        {addMemberSearchTerm ? "No colleagues match your search" : "All colleagues are already in this group"}
                      </p>
                    ) : (
                      addMemberFilteredContacts.map((c) => {
                        const isChecked = addMemberIds.has(c._id);
                        return (
                          <div
                            key={c._id}
                            onClick={() => toggleAddMemberSelection(c._id)}
                            className={`flex items-center justify-between p-2 rounded-xl cursor-pointer transition-colors ${
                              isChecked ? "bg-[#E2E8F0]/70 border border-slate-300/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <div className="w-8 h-8 rounded-xl bg-[#334155] text-white flex items-center justify-center font-bold text-xs flex-shrink-0 overflow-hidden">
                                {getAvatarImage(c) ? (
                                  <img
                                    src={getAvatarImage(c)}
                                    alt={c.name || "User"}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                      if (e.currentTarget.nextElementSibling) {
                                        e.currentTarget.nextElementSibling.style.display = "flex";
                                      }
                                    }}
                                  />
                                ) : null}
                                <span className={getAvatarImage(c) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                                  {getInitials(c)}
                                </span>
                              </div>
                              <div className="truncate">
                                <p className="text-xs font-bold text-slate-800 truncate">{c.name}</p>
                                <p className="text-[10px] text-slate-400 truncate">{getEmployeeRole(c) || c.department || c.employeeId}</p>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="w-4 h-4 text-[#334155] rounded border-slate-300 focus:ring-[#334155] cursor-pointer"
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  onClick={() => setIsAddMemberModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddMembers}
                  disabled={addingMembers || addMemberIds.size === 0}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#334155] hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-slate-200 transition-all flex items-center gap-2"
                >
                  {addingMembers ? (
                    <>
                      <FaSpinner className="animate-spin" size={12} />
                      <span>Adding...</span>
                    </>
                  ) : (
                    <span>Add to Group ({addMemberIds.size})</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── GROUP INFO & MEMBERS MODAL ───────────────────────── */}
        {isGroupInfoModalOpen && selectedGroup && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center font-black text-lg">
                    {getInitials(selectedGroup?.name, "G")}
                  </div>
                  <div>
                    <h3 className="font-black text-lg">{selectedGroup.name}</h3>
                    <p className="text-xs text-indigo-100">{selectedGroup.members?.length || 0} members</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsGroupInfoModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              {selectedGroup.description && (
                <div className="px-5 pt-4 pb-1">
                  <p className="text-xs text-slate-500 font-medium bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {selectedGroup.description}
                  </p>
                </div>
              )}

              <div className="p-5 space-y-2 overflow-y-auto flex-1 custom-scrollbar">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Members ({selectedGroup.members?.length || 0})
                  </p>
                  <button
                    onClick={() => {
                      setIsGroupInfoModalOpen(false);
                      setAddMemberIds(new Set());
                      setAddMemberSearchTerm("");
                      setIsAddMemberModalOpen(true);
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FaUserPlus size={12} />
                    <span>Add Member</span>
                  </button>
                </div>
                <div className="space-y-1.5">
                  {selectedGroup.members?.map((m, idx) => {
                    const memberId = m.userId?._id || m.userId;
                    const isOnline = onlineUserIds.has(memberId?.toString());
                    const isCreator = sameId(selectedGroup.createdBy, memberId);
                    return (
                      <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 border border-slate-100/80">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-500 text-white font-bold flex items-center justify-center text-xs overflow-hidden">
                              {getAvatarImage(m.user) ? (
                                <img
                                  src={getAvatarImage(m.user)}
                                  alt={m.user?.name || "Member"}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                    if (e.currentTarget.nextElementSibling) {
                                      e.currentTarget.nextElementSibling.style.display = "flex";
                                    }
                                  }}
                                />
                              ) : null}
                              <span className={getAvatarImage(m.user) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                                {getInitials(m.user, "M")}
                              </span>
                            </div>
                            <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${isOnline ? "bg-emerald-500" : "bg-slate-300"}`} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              {m.user?.name || "Member"} {sameId(memberId, currentUserId) ? "(You)" : ""}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {m.user?.positionName || m.user?.department || m.user?.employeeId || "Team Member"}
                            </p>
                          </div>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${m.role === "admin" || isCreator ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                          {m.role === "admin" || isCreator ? "Admin" : "Member"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                {isSelectedGroupAdmin ? (
                  <button
                    onClick={() => {
                      setIsGroupInfoModalOpen(false);
                      handleDeleteGroup(selectedGroup._id);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 transition-colors flex items-center gap-1.5"
                  >
                    <FaTrash size={11} />
                    <span>Delete Group</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setIsGroupInfoModalOpen(false);
                      handleLeaveGroup(selectedGroup._id);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors flex items-center gap-1.5"
                  >
                    <FaSignOutAlt size={11} />
                    <span>Leave Group</span>
                  </button>
                )}
                <button
                  onClick={() => setIsGroupInfoModalOpen(false)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-all shadow-xs"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── DIRECT CONTACT INFO MODAL ───────────────────────── */}
        {isDirectProfileModalOpen && selectedChatUser && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-sm w-full border border-slate-100 overflow-hidden flex flex-col"
            >
              <div className="p-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-center relative">
                <button
                  onClick={() => setIsDirectProfileModalOpen(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
                >
                  <FaTimes size={14} />
                </button>
                <div className="w-16 h-16 rounded-2xl bg-white/20 mx-auto mb-3 flex items-center justify-center text-2xl font-black border-2 border-white/30 overflow-hidden">
                  {getAvatarImage(selectedChatUser) ? (
                    <img
                      src={getAvatarImage(selectedChatUser)}
                      alt={selectedChatUser.name || "User"}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                        if (e.currentTarget.nextElementSibling) {
                          e.currentTarget.nextElementSibling.style.display = "flex";
                        }
                      }}
                    />
                  ) : null}
                  <span className={getAvatarImage(selectedChatUser) ? "hidden" : "flex items-center justify-center w-full h-full"}>
                    {getInitials(selectedChatUser)}
                  </span>
                </div>
                <h3 className="font-black text-lg">{selectedChatUser.name}</h3>
                <p className="text-xs text-blue-100 font-medium mt-0.5">
                  {getEmployeeRole(selectedChatUser)}
                </p>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold mt-2">
                  <span className={`w-2 h-2 rounded-full ${onlineUserIds.has(selectedChatUser._id?.toString()) ? "bg-emerald-400" : "bg-slate-300"}`} />
                  <span>{onlineUserIds.has(selectedChatUser._id?.toString()) ? "Online" : formatLastSeen(selectedChatUser.lastSeen)}</span>
                </div>
              </div>

              <div className="p-5 space-y-3">
                {selectedChatUser.employeeId && (
                  <div className="flex justify-between items-center text-xs py-1.5 border-b border-slate-100 gap-3">
                    <span className="font-semibold text-slate-500 flex-shrink-0">Employee ID</span>
                    <span className="font-bold text-slate-800 text-right">{selectedChatUser.employeeId}</span>
                  </div>
                )}
                {getEmployeeDept(selectedChatUser) && (
                  <div className="flex justify-between items-center text-xs py-1.5 border-b border-slate-100 gap-3">
                    <span className="font-semibold text-slate-500 flex-shrink-0">Department</span>
                    <span className="font-bold text-slate-800 text-right">{getEmployeeDept(selectedChatUser)}</span>
                  </div>
                )}
                {selectedChatUser.email && (
                  <div className="flex justify-between items-start text-xs py-1.5 border-b border-slate-100 gap-3">
                    <span className="font-semibold text-slate-500 flex-shrink-0">Email</span>
                    <a
                      href={`mailto:${selectedChatUser.email}`}
                      className="font-bold text-slate-800 hover:text-blue-600 transition-colors text-right break-all select-all leading-relaxed"
                      title={selectedChatUser.email}
                    >
                      {selectedChatUser.email}
                    </a>
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-100 text-right">
                <button
                  onClick={() => setIsDirectProfileModalOpen(false)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-all shadow-xs"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── PIN DURATION MODAL ("Choose how long your pin lasts") ── */}
        {pinTargetMsg && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]"
            onClick={() => setPinTargetMsg(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl max-w-sm w-full border border-slate-100 p-6 flex flex-col"
            >
              <h3 className="text-base font-black text-slate-800 mb-1">
                Choose how long your pin lasts
              </h3>
              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                You can unpin at any time.
              </p>

              <div className="space-y-2 mb-6">
                {[
                  { value: "24h", label: "24 hours" },
                  { value: "7d", label: "7 days" },
                  { value: "always", label: "Always" },
                ].map((opt) => {
                  const selected = pinDuration === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPinDuration(opt.value)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        selected
                          ? "bg-[#E2E8F0]/75 border-[#334155]/45 text-slate-900 font-bold"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                          selected ? "border-[#334155]" : "border-slate-400"
                        }`}
                      >
                        {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#334155]" />}
                      </span>
                      <span className="text-sm">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPinTargetMsg(null)}
                  className="px-4 py-2 rounded-full text-xs font-bold text-[#334155] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = pinTargetMsg;
                    const chosen = pinDuration;
                    setPinTargetMsg(null);
                    togglePinMessage(target, true, chosen);
                  }}
                  className="px-6 py-2 rounded-full text-xs font-bold text-white bg-[#334155] hover:bg-slate-800 shadow-sm transition-colors cursor-pointer"
                >
                  Pin
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── DELETE MESSAGE(S) MODAL (Delete for me vs Delete for everyone) ── */}
        {deleteTargetMsgs.length > 0 && (() => {
          const allSelectedDeletableForEveryone = deleteTargetMsgs.every(
            (m) =>
              !m.deletedForEveryone &&
              (sameId(m.sender?._id ?? m.sender, currentUserId) || isSelectedGroupAdmin || user?.role === "admin")
          );
          const deleteIds = deleteTargetMsgs.map((m) => m._id);

          return (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]">
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white rounded-3xl shadow-2xl max-w-xs w-full border border-slate-100 p-6 flex flex-col text-center"
              >
                <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-rose-100">
                  <FaTrash size={18} />
                </div>
                <h3 className="text-base font-black text-slate-800 mb-1">
                  {deleteTargetMsgs.length === 1 ? "Delete Message?" : `Delete ${deleteTargetMsgs.length} Messages?`}
                </h3>
                <p className="text-xs text-slate-500 mb-5 leading-relaxed">
                  {allSelectedDeletableForEveryone
                    ? `Choose how you want to delete ${deleteTargetMsgs.length === 1 ? "this message" : "these messages"}.`
                    : `Remove ${deleteTargetMsgs.length === 1 ? "this message" : "selected messages"} from your chat view.`}
                </p>

                <div className="flex flex-col gap-2">
                  {/* Delete for everyone option: available if all selected are sent by you or admin */}
                  {allSelectedDeletableForEveryone && (
                    <button
                      onClick={() => executeDeleteMessages(deleteIds, "for_everyone")}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-all shadow-md shadow-rose-200 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <FaTrash size={11} />
                      <span>Delete for everyone</span>
                    </button>
                  )}

                  {/* Delete for me option: always available (works on both sent and received) */}
                  <button
                    onClick={() => executeDeleteMessages(deleteIds, "for_me")}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      allSelectedDeletableForEveryone
                        ? "text-slate-700 bg-slate-100 hover:bg-slate-200"
                        : "text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-200"
                    }`}
                  >
                    <span>Delete for me</span>
                  </button>

                  {/* Cancel button */}
                  <button
                    onClick={() => setDeleteTargetMsgs([])}
                    className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-600 transition-all mt-1 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}

        {/* ── FORWARD MESSAGE(S) MODAL ── */}
        {forwardTargetMsgs.length > 0 && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-100 overflow-hidden flex flex-col max-h-[82vh]"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-[#F8FAFC]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E2E8F0] text-[#334155] flex items-center justify-center">
                    <FaAngleDoubleRight size={14} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-800">
                      {forwardTargetMsgs.length === 1 ? "Forward Message" : `Forward ${forwardTargetMsgs.length} Messages`}
                    </h3>
                    <p className="text-[11px] text-slate-500">Choose one or more chats</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isForwarding) return;
                    setForwardTargetMsgs([]);
                    setForwardingTargets(new Set());
                    setForwardSearchTerm("");
                  }}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
                >
                  <FaTimes size={14} />
                </button>
              </div>

              <div className="px-5 pt-4 pb-2 space-y-3">
                <div className="bg-[#F8FAFC] border border-slate-200 rounded-2xl px-3.5 py-2.5 border-l-4 border-l-[#334155]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                    {forwardTargetMsgs.length === 1 ? "Message Preview" : `${forwardTargetMsgs.length} Selected Messages`}
                  </p>
                  <p className="text-xs text-slate-700 line-clamp-2 break-words">
                    {forwardTargetMsgs.length === 1
                      ? (forwardTargetMsgs[0].message?.trim() || getAttachmentLabel(forwardTargetMsgs[0].attachments || []) || "Attachment")
                      : `${forwardTargetMsgs[0].message?.trim() || getAttachmentLabel(forwardTargetMsgs[0].attachments || []) || "Message"} (+${forwardTargetMsgs.length - 1} more)`}
                  </p>
                </div>

                <div className="relative">
                  <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={12} />
                  <input
                    type="text"
                    value={forwardSearchTerm}
                    onChange={(e) => setForwardSearchTerm(e.target.value)}
                    placeholder="Search colleagues or teams..."
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-[#334155]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-2 space-y-1.5 custom-scrollbar min-h-[180px]">
                {(() => {
                  const q = forwardSearchTerm.trim().toLowerCase();
                  const seenDm = new Set();
                  const mergedUsers = [...chatList, ...contacts].filter((u) => {
                    const uid = u?._id?.toString();
                    if (!uid || sameId(uid, currentUserId) || seenDm.has(uid)) return false;
                    seenDm.add(uid);
                    return !q || (u.name || "").toLowerCase().includes(q) || (u.department || "").toLowerCase().includes(q);
                  });
                  const matchingGroups = (groups || []).filter((g) => (
                    g?._id && !g.isDeleted && (!q || (g.name || "").toLowerCase().includes(q))
                  ));

                  if (mergedUsers.length === 0 && matchingGroups.length === 0) {
                    return (
                      <div className="text-center py-8 text-xs text-slate-400">
                        No matching colleagues or teams found.
                      </div>
                    );
                  }

                  return (
                    <>
                      {matchingGroups.length > 0 && (
                        <div className="pt-1 pb-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">
                            Teams
                          </p>
                          <div className="space-y-1">
                            {matchingGroups.map((g) => {
                              const key = `group_${g._id}`;
                              const checked = forwardingTargets.has(key);
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => toggleForwardTarget(key)}
                                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                                    checked
                                      ? "bg-[#E2E8F0]/80 border-[#334155]/40 text-slate-900"
                                      : "bg-white border-slate-100 hover:bg-slate-50 text-slate-700"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-[#334155] text-white flex items-center justify-center text-xs font-bold flex-shrink-0">
                                      <FaUsers size={12} />
                                    </div>
                                    <div className="text-left min-w-0">
                                      <p className="text-xs font-bold truncate">{g.name}</p>
                                      <p className="text-[10px] text-slate-500">
                                        {g.members?.length || 0} members
                                      </p>
                                    </div>
                                  </div>
                                  <div className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 ${
                                    checked ? "bg-[#334155] border-[#334155] text-white" : "border-slate-300 bg-white"
                                  }`}>
                                    {checked && <FaCheck size={9} />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {mergedUsers.length > 0 && (
                        <div className="pt-1 pb-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">
                            Direct Chats
                          </p>
                          <div className="space-y-1">
                            {mergedUsers.map((u) => {
                              const key = `dm_${u._id}`;
                              const checked = forwardingTargets.has(key);
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => toggleForwardTarget(key)}
                                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                                    checked
                                      ? "bg-[#E2E8F0]/80 border-[#334155]/40 text-slate-900"
                                      : "bg-white border-slate-100 hover:bg-slate-50 text-slate-700"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-[#E2E8F0] text-[#334155] flex items-center justify-center text-xs font-bold flex-shrink-0 uppercase">
                                      {(u.name || "?").charAt(0)}
                                    </div>
                                    <div className="text-left min-w-0">
                                      <p className="text-xs font-bold truncate">{u.name}</p>
                                      <p className="text-[10px] text-slate-500 truncate">
                                        {u.positionName || u.department || u.role || "Member"}
                                      </p>
                                    </div>
                                  </div>
                                  <div className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 ${
                                    checked ? "bg-[#334155] border-[#334155] text-white" : "border-slate-300 bg-white"
                                  }`}>
                                    {checked && <FaCheck size={9} />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-100 bg-[#F8FAFC] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isForwarding) return;
                    setForwardTargetMsgs([]);
                    setForwardingTargets(new Set());
                    setForwardSearchTerm("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeForwardMessage}
                  disabled={forwardingTargets.size === 0 || isForwarding}
                  className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                    forwardingTargets.size > 0 && !isForwarding
                      ? "bg-[#334155] hover:bg-slate-800 text-white shadow-sm cursor-pointer"
                      : "bg-slate-200 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  {isForwarding ? (
                    <>
                      <FaSpinner size={11} className="animate-spin" />
                      <span>Forwarding...</span>
                    </>
                  ) : (
                    <>
                      <FaPaperPlane size={11} />
                      <span>Forward{forwardingTargets.size > 0 ? ` (${forwardingTargets.size})` : ""}</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ── MESSAGE INFO PANEL (WhatsApp-style Read / Delivered Receipts) ── */}
        {infoTargetMsg && (
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-[999]"
            onClick={() => { setInfoTargetMsg(null); setMessageInfoData(null); }}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]"
            >
              {/* Header */}
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-white">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setInfoTargetMsg(null); setMessageInfoData(null); }}
                    className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Close"
                  >
                    <FaTimes size={15} />
                  </button>
                  <h3 className="text-sm font-black text-slate-800">Message info</h3>
                </div>
                {isLoadingMessageInfo && (
                  <FaSpinner size={12} className="animate-spin text-slate-400" />
                )}
              </div>

              {/* Message Preview Strip */}
              <div className="px-5 py-4 bg-[#F8FAFC] chat-bubbles-wallpaper border-b border-slate-200 flex justify-end">
                <div className="bg-[#E2E8F0] text-slate-900 border border-slate-300/80 rounded-2xl rounded-tr-none px-4 py-2.5 shadow-xs max-w-[85%]">
                  {infoTargetMsg.replyTo && (infoTargetMsg.replyTo.message || infoTargetMsg.replyTo.attachmentLabel || infoTargetMsg.replyTo.senderName) && (
                    <div className="mb-1.5 px-2.5 py-1 rounded-lg border-l-2 border-[#334155] bg-white/75">
                      <p className="text-[10px] font-bold text-[#334155] truncate">
                        {infoTargetMsg.replyTo.senderName || "Message"}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {infoTargetMsg.replyTo.message || infoTargetMsg.replyTo.attachmentLabel || "Attachment"}
                      </p>
                    </div>
                  )}
                  <p className="text-sm font-normal leading-relaxed whitespace-pre-wrap break-words">
                    {infoTargetMsg.message?.trim() || getAttachmentLabel(infoTargetMsg.attachments || []) || "Attachment"}
                  </p>
                  <div className="flex items-center justify-end gap-1.5 mt-1 text-[#334155]/80">
                    <span className="text-[10px] font-medium">
                      {formatTimeWithAmPm(infoTargetMsg.createdAt)}
                    </span>
                    <FaCheckDouble
                      className={`text-[11px] ${
                        (messageInfoData?.isGroup
                          ? (messageInfoData?.readBy?.length || 0) > 0
                          : (messageInfoData?.isRead || infoTargetMsg.isRead))
                          ? "text-sky-600"
                          : "opacity-45"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Receipt Details Body */}
              <div className="flex-1 overflow-y-auto bg-white custom-scrollbar">
                {messageInfoData?.isGroup ? (
                  <div className="divide-y divide-slate-100">
                    {[
                      {
                        key: "readBy",
                        title: "Read by",
                        iconColor: "text-sky-600",
                        list: messageInfoData.readBy || [],
                        emptyText: "Not read by anyone yet",
                        timeField: "readAt",
                        remainingCount: (messageInfoData.deliveredTo || []).length,
                      },
                      {
                        key: "deliveredTo",
                        title: "Delivered to",
                        iconColor: "text-slate-400",
                        list: messageInfoData.deliveredTo || [],
                        emptyText: "All members have read this message",
                        timeField: "deliveredAt",
                        remainingCount: 0,
                      },
                    ].map((section) => (
                      <div key={section.key} className="px-5 py-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FaCheckDouble size={13} className={section.iconColor} />
                            <span className="text-xs font-bold text-slate-700">{section.title}</span>
                          </div>
                          {section.list.length > 0 && (
                            <span className="text-[11px] font-semibold text-slate-400">
                              {section.list.length}
                            </span>
                          )}
                        </div>

                        {section.list.length === 0 ? (
                          <p className="text-xs text-slate-400 pl-5">{section.emptyText}</p>
                        ) : (
                          <div className="space-y-3">
                            {section.list.map((member) => {
                              const imgSrc = getAvatarImage(member);
                              const metaText = member.positionName || member.employeeId || member.department || "";
                              return (
                                <div key={member.userId} className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-full bg-[#E2E8F0] text-[#334155] flex items-center justify-center text-xs font-bold flex-shrink-0 overflow-hidden border border-slate-200">
                                      {imgSrc ? (
                                        <img
                                          src={imgSrc}
                                          alt={member.name || "Member"}
                                          className="w-full h-full object-cover"
                                          onError={(e) => {
                                            e.currentTarget.style.display = "none";
                                            if (e.currentTarget.nextElementSibling) {
                                              e.currentTarget.nextElementSibling.style.display = "flex";
                                            }
                                          }}
                                        />
                                      ) : null}
                                      <span className={imgSrc ? "hidden" : "flex items-center justify-center w-full h-full uppercase"}>
                                        {getInitials(member)}
                                      </span>
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-800 truncate">
                                        {member.name || "Member"}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        {formatMessageInfoTime(member[section.timeField] || infoTargetMsg.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                  {metaText && (
                                    <span className="text-[11px] text-slate-400 truncate max-w-[130px] flex-shrink-0">
                                      {metaText}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {section.key === "readBy" && section.remainingCount > 0 && (
                          <p className="text-[11px] font-medium text-slate-500 pt-1">
                            {section.remainingCount} remaining
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 space-y-5">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <FaCheckDouble size={13} className="text-sky-600" />
                        <span className="text-xs font-bold text-slate-800">Read</span>
                      </div>
                      <p className="text-xs text-slate-500 pl-6">
                        {messageInfoData?.readAt
                          ? formatMessageInfoTime(messageInfoData.readAt)
                          : (messageInfoData?.isRead || infoTargetMsg.isRead)
                          ? "Read"
                          : "-"}
                      </p>
                    </div>

                    <div className="border-t border-slate-100" />

                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <FaCheckDouble size={13} className="text-slate-400" />
                        <span className="text-xs font-bold text-slate-800">Delivered</span>
                      </div>
                      <p className="text-xs text-slate-500 pl-6">
                        {formatMessageInfoTime(messageInfoData?.deliveredAt || infoTargetMsg.createdAt)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-up { animation: slide-up 0.2s ease-out forwards; }
        
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fade-in { animation: fade-in 0.2s ease-out forwards; }
      `}</style>
    </div>
  );
};

export default ConnectWithEmployee;
