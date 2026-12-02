import "dotenv/config.js";


import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import http from "http";
import path from "path";
import { Server } from "socket.io";
import Employee from "./models/employeeModel.js";
import SupportAdmin from "./models/supportAdminModel.js";
import Admin from "./models/adminModel.js";
import { recordFieldWorkLocationForEmployee } from "./controllers/fieldTrackingController.js";

/*   sagar ==================== ROUTE IMPORTS ==================== */
import employeeRoutes from "./routes/employeeRoutes.js";
import holidayRoutes from "./routes/holidayRoutes.js";
import noticeRoutes from "./routes/noticeRoutes.js";
import overtimeRoutes from "./routes/overtimeRoutes.js";
import leaveRoutes from "./routes/leaveRoutes.js";
import EmployeeattendanceRoutes from "./routes/EmployeeattendanceRoutes.js";
import AdminAttendanceRoutes from "./routes/AdminAttendanceRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import profilePicRoutes from "./routes/ProfilePicRoute.js";
import idleTimeRoutes from "./routes/idleTimeRoutes.js";
import shiftRoutes from "./routes/shiftRoutes.js";
import categoryAssignmentRoutes from "./routes/categoryAssignmentRoutes.js";
import adminRoutes from "./routes/locationsetting.js";
import requestWorkModeRoutes from "./routes/requestWorkModeRoutes.js";
import punchOutRoutes from "./routes/punchOutRequestRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import meetingRoutes from "./routes/meetingRoutes.js";
import rulesRoutes from "./routes/rules.js";
import chatRoutes from "./routes/messageRoutes.js";
import payrollRoutes from "./routes/payroll.js";
import payrollGroupRoutes from "./routes/payrollGroupRoutes.js";
import payrollOverrideRoutes from "./routes/payrollOverrideRoutes.js";
import adminAuthRoutes from "./routes/adminAuthRoutes.js";
import companyRoutes from "./routes/companyRoutes.js";
import invitedEmployeeRoutes from "./routes/invitedEmployeeRoutes.js";
import mailRoutes from "./routes/mailRoutes.js";
import issueRoutes from "./routes/issueRoutes.js";
import offerLetterRoutes from "./routes/offerLetterRoutes.js";
import offerResponseRoutes from "./routes/offerResponseRoutes.js";
import inductionRoutes from "./routes/inductionRoutes.js";
import resignationRoutes from "./routes/resignationRoutes.js";
import workRoutes from "./routes/workRoutes.js";
import webauthnRoutes from "./routes/webauthnRoutes.js";
import faceAuthRoutes from "./routes/faceAuthRoutes.js";
import generalLetterRoutes from "./routes/generalLetterRoutes.js";
import adminTaskRoutes from "./routes/adminTaskRoutes.js";
const { employeeWorkRoutes, adminWorkRoutes } = workRoutes;

/* ==================== ðŸ”¹ RAZORPAY IMPORT ==================== */
import razorpayRoutes from "./routes/razorpayRoutes.js";
import masterRoutes from "./routes/masterRoutes.js";
import demoRequestRoutes from "./routes/Demorequest.js";
import payrollcandidatesRoutes from "./routes/payrollcandidatesRoutes.js";
import documentVerificationRoutes from "./routes/documentVerificationRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";

import initBirthdayCron from "./cron/birthdayCron.js";
import copilotRoutes from "./routes/copilotRoutes.js";
import adminCopilotRoutes from "./routes/adminCopilotRoutes.js";
import { seedCopilotKnowledge } from "./services/copilotIngestion.js";
import { ensureDocumentVerificationIntegrity } from "./models/DocumentVerification.js";
import welcomeKitRoutes from "./routes/Welcomekitroutes.js";
import fieldTrackingRoutes from "./routes/fieldTrackingRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";

/* ==================== DOMAIN IMPORTS ==================== */
import { subdomainMiddleware } from "./middleware/subdomainmiddleware.js";
import domainRoutes from "./routes/Domainroutes.js";
import trackerUpdateRoutes from "./routes/trackerUpdateRoutes.js";

const app = express();
const server = http.createServer(app);

app.set("trust proxy", 1);

/* ==================== âœ… FORCE WWW REDIRECT ==================== */
app.use((req, res, next) => {
  if (req.hostname === "vwsync.com") {
    return res.redirect(301, "https://www.vwsync.com" + req.originalUrl);
  }
  next();
});

/* ==================== âœ… ALLOWED ORIGINS ==================== */
const allowedOrigins = [
  "https://vwsync.com",
  "https://www.vwsync.com",
  "http://vwsync.com",
  "http://localhost:5173",
  "http://localhost:3000",
  "https://hrms-vaz.netlify.app",
  "https://hrms-subscription-kill.onrender.com",
];

/* ==================== âœ… ORIGIN CHECK ==================== */
const isAllowedOrigin = (origin) => {
  if (!origin) return true;

  if (allowedOrigins.includes(origin)) {
    return true;
  }

  // allow all subdomains
  if (/^https?:\/\/([a-z0-9-]+\.)?vwsync\.com$/i.test(origin)) {
    return true;
  }

  // allow vercel deployments
  if (/^https:\/\/([a-z0-9-]+\.)?vercel\.app$/i.test(origin)) {
    return true;
  }

  return false;
};

/* ==================== âœ… SUBDOMAIN MIDDLEWARE ==================== */
app.use(subdomainMiddleware);

/* ==================== âœ… CORS ==================== */
const corsOptions = {
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
    } else {
      console.warn("âŒ Blocked by CORS:", origin);
      callback(new Error("Not allowed by CORS"));
    }
  },

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
  ],

  credentials: true,
};

app.use(cors(corsOptions));

/* ==================== âœ… IMPORTANT PREFLIGHT FIX ==================== */
app.options("*", cors(corsOptions));

/* ==================== BODY PARSERS ==================== */
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

/* ==================== SOCKET.IO ==================== */
const userSocketMap = new Map();
const onlineUsersMap = new Map();

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Socket CORS Error"));
      }
    },

    methods: ["GET", "POST"],
    credentials: true,
  },

  transports: ["websocket", "polling"],
  pingTimeout: 60000,
});

app.set("io", io);
app.set("userSocketMap", userSocketMap);
app.set("onlineUsersMap", onlineUsersMap);

/* ==================== SOCKET CONNECTION ==================== */
io.on("connection", (socket) => {
  console.log("yes Socket Connected:", socket.id);

  const handleUserConnect = (rawUserId) => {
    if (!rawUserId) return;
    let userId = rawUserId;
    if (typeof rawUserId === "object" && rawUserId !== null) {
      userId = rawUserId.actualId || rawUserId._id || rawUserId.id;
    }
    if (!userId || userId === "admin") return;
    const uid = userId.toString();
    socket.userId = uid;
    userSocketMap.set(uid, socket.id);
    socket.join(`user_${uid}`);

    if (!onlineUsersMap.has(uid)) {
      onlineUsersMap.set(uid, new Set());
    }
    const userSockets = onlineUsersMap.get(uid);
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    if (wasOffline) {
      io.emit("presence:status", { userId: uid, isOnline: true });
    }
  };

  socket.on("register", (userId) => {
    handleUserConnect(userId);
  });

  socket.on("authenticate", (userId) => {
    handleUserConnect(userId);
  });

  socket.on("presence:get_online", (ack) => {
    if (typeof ack === "function") {
      const activeIds = Array.from(onlineUsersMap.keys()).filter(
        (id) => (onlineUsersMap.get(id)?.size || 0) > 0
      );
      ack(activeIds);
    }
  });

  // Group Socket Rooms & Typing
  socket.on("join_group", (groupId) => {
    if (groupId) {
      socket.join(`group_${groupId.toString()}`);
    }
  });

  socket.on("leave_group", (groupId) => {
    if (groupId) {
      socket.leave(`group_${groupId.toString()}`);
    }
  });

  socket.on("group_typing_start", ({ groupId, senderId, senderName }) => {
    if (groupId) {
      socket.to(`group_${groupId.toString()}`).emit("group_user_typing", {
        groupId: groupId.toString(),
        userId: senderId,
        userName: senderName,
      });
    }
  });

  socket.on("group_typing_stop", ({ groupId, senderId }) => {
    if (groupId) {
      socket.to(`group_${groupId.toString()}`).emit("group_user_stopped_typing", {
        groupId: groupId.toString(),
        userId: senderId,
      });
    }
  });

  socket.on("fieldTracking:postLocation", async (payload = {}, ack) => {
    try {
      if (!socket.userId) {
        if (typeof ack === "function") ack({ ok: false, message: "Not authenticated." });
        return;
      }

      const employee = await Employee.findById(socket.userId).lean();
      if (!employee) {
        if (typeof ack === "function") ack({ ok: false, message: "Employee not found." });
        return;
      }

      const result = await recordFieldWorkLocationForEmployee({
        employee,
        tripId: payload.tripId,
        body: {
          latitude: payload.point?.latitude ?? payload.latitude,
          longitude: payload.point?.longitude ?? payload.longitude,
          accuracy: payload.point?.accuracy ?? payload.accuracy,
          speed: payload.point?.speed ?? payload.speed,
          heading: payload.point?.heading ?? payload.heading,
          recordedAt: payload.point?.recordedAt ?? payload.recordedAt,
          distanceKm: payload.distanceKm,
          stoppedSeconds: payload.stoppedSeconds,
          stops: payload.stops,
          breaks: payload.breaks,
        },
        io,
      });

      if (result.error) {
        if (typeof ack === "function") {
          ack({
            ok: false,
            trackingDisabled: result.error.trackingDisabled,
            message: result.error.message,
          });
        }
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, trip: result.trip });
      }
    } catch (error) {
      console.error("fieldTracking:postLocation socket error:", error);
      if (typeof ack === "function") {
        ack({ ok: false, message: "Failed to record location." });
      }
    }
  });

  socket.on("typing_start", ({ receiverId, senderId, senderName }) => {
    if (receiverId) {
      io.to(`user_${receiverId.toString()}`).emit("user_typing", { userId: senderId, userName: senderName });
    }
  });

  socket.on("typing_stop", ({ receiverId, senderId }) => {
    if (receiverId) {
      io.to(`user_${receiverId.toString()}`).emit("user_stopped_typing", { userId: senderId });
    }
  });

  socket.on("disconnect", () => {
    console.log("âŒ Socket Disconnected:", socket.id);

    for (const [userId, socketId] of userSocketMap.entries()) {
      if (socketId === socket.id) {
        userSocketMap.delete(userId);
        break;
      }
    }

    if (socket.userId && onlineUsersMap.has(socket.userId)) {
      const userSockets = onlineUsersMap.get(socket.userId);
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        onlineUsersMap.delete(socket.userId);
        const lastSeen = new Date();
        io.emit("presence:status", {
          userId: socket.userId,
          isOnline: false,
          lastSeen,
        });

        const uid = socket.userId;
        (async () => {
          try {
            const emp = await Employee.findByIdAndUpdate(uid, { lastSeen }, { new: true });
            if (!emp) {
              const sa = await SupportAdmin.findByIdAndUpdate(uid, { lastSeen }, { new: true });
              if (!sa) {
                await Admin.findByIdAndUpdate(uid, { lastSeen });
              }
            }
          } catch (err) {
            console.error("Error updating lastSeen on disconnect:", err.message);
          }
        })();
      }
    }
  });
});

/* ==================== SECURITY HEADERS ==================== */
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!req.originalUrl.includes("/proxy-doc")) {
    res.setHeader("X-Frame-Options", "DENY");
  }

  res.setHeader("X-XSS-Protection", "1; mode=block");

  next();
});

/* ==================== DATABASE ==================== */
mongoose.set("strictQuery", false);

const connectMongoDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log("✅ MongoDB Connected");
    // Seed/verify HR knowledge base embeddings into MongoDB (hash-based content versioning)
    seedCopilotKnowledge("global").catch((err) =>
      console.warn("⚠️ Copilot knowledge seeding error:", err.message)
    );
    // Clean up any legacy duplicate doc-verification rows and enforce { email, company } uniqueness
    ensureDocumentVerificationIntegrity().catch((err) =>
      console.warn("⚠️ DocumentVerification integrity check error:", err.message)
    );
    // Initialize automated scheduled jobs
    initBirthdayCron();
  } catch (err) {
    console.error("❌ MongoDB Connection Error:", err.message);
    if (err.message.includes("ECONNREFUSED") || err.message.includes("querySrv")) {
      console.error("💡 TIP: DNS SRV resolution failed. Ensure your network allows DNS queries or whitelist your IP in MongoDB Atlas.");
    }
  }
};

connectMongoDB();

mongoose.connection.on("disconnected", () => {
  console.log("âš ï¸  MongoDB Disconnected");
});

mongoose.connection.on("reconnected", () => {
  console.log("✅ MongoDB Reconnected");
});

/* ==================== HEALTH ==================== */
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    dbState: mongoose.connection.readyState,
  });
});

/* ==================== STATIC ==================== */
app.use("/public", express.static(path.join(process.cwd(), "public")));

/* ==================== ROUTES ==================== */
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/holidays", holidayRoutes);
app.use("/api/notices", noticeRoutes);
app.use("/api/overtime", overtimeRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/attendance", EmployeeattendanceRoutes);
app.use("/api/admin/attendance", AdminAttendanceRoutes);
app.use("/api/profile", profilePicRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/idletime", idleTimeRoutes);
app.use("/api/shifts", shiftRoutes);
app.use("/api/category-assign", categoryAssignmentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin", adminAuthRoutes);
app.use("/api/work-mode", requestWorkModeRoutes);
app.use("/api/punchoutreq", punchOutRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/rules", rulesRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/payroll", payrollRoutes);
app.use("/api/payroll-groups", payrollGroupRoutes);
app.use("/api/payroll-overrides", payrollOverrideRoutes);
app.use("/api/payroll", payrollcandidatesRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/invited-employees", invitedEmployeeRoutes);
app.use("/api/mail", mailRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api/offer-letters", offerLetterRoutes);
app.use("/api/offer-letters", offerResponseRoutes);
app.use("/api/doc-verification", documentVerificationRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/copilot", copilotRoutes);
app.use("/api/admin/copilot", adminCopilotRoutes);
app.use("/api/induction", inductionRoutes);
app.use("/api/resignations", resignationRoutes);
app.use("/api/welcome-kit", welcomeKitRoutes);
app.use("/api/general-letters", generalLetterRoutes);
app.use("/api/field-tracking", fieldTrackingRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/work", employeeWorkRoutes);
app.use("/api/work/admin", adminWorkRoutes);
app.use("/api/admin-tasks", adminTaskRoutes);
app.use("/api/webauthn", webauthnRoutes);
app.use("/api/face-auth", faceAuthRoutes);

/* ==================== ðŸ”¹ RAZORPAY ROUTES ==================== */
app.use("/api/razorpay", razorpayRoutes);
app.use("/api/master", masterRoutes);
app.use("/api/superadmin", masterRoutes);
app.use("/api/demo-request", demoRequestRoutes);
app.use("/api/domain", domainRoutes);
app.use("/api/tracker", trackerUpdateRoutes);

/* ==================== FRONTEND ==================== */
app.use(express.static(path.join(process.cwd(), "../FRONTEND/dist")));

app.get("*", (req, res, next) => {
  if (req.originalUrl.startsWith("/api")) {
    return next();
  }

  res.sendFile(
    path.join(process.cwd(), "../FRONTEND/dist/index.html"),
    (err) => {
      if (err) {
        res.status(500).send("Frontend build not found");
      }
    }
  );
});

/* ==================== 404 ==================== */
app.use("/api", (req, res) => {
  res.status(404).json({
    message: `API route ${req.method} ${req.url} not found`,
  });
});

/* ==================== ERROR HANDLER ==================== */
app.use((err, req, res, next) => {
  console.error("ðŸš¨ Server Error:", err.message);

  res.status(err.status || 500).json({
    message: err.message || "Internal Server Error",
  });
});

/* ==================== START SERVER ==================== */
const PORT = process.env.PORT || 5000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`ðŸš€ Server running on port ${PORT}`);
});
