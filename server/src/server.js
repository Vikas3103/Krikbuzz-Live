
import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import http from "http";

// import { Server } from "socket.io";

import connectDB from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";
import seedAdmin from "./services/adminSeeder.js";
import matchRoutes from "./routes/match.routes.js";
import { startDemoSimulator } from "./services/matchSimulator.js";
import {
  attachMatchWebSocket
} from "./sockets/matchSocket.js";

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
attachMatchWebSocket(httpServer);

// Socket.IO configuration

// const io = new Server(httpServer, {
//   cors: {
//     origin: process.env.CLIENT_URL,
//     methods: ["GET", "POST"]
//   }
// });

// Global middleware
app.use(helmet());

app.use(cors({
  origin: process.env.CLIENT_URL
}));

app.use(express.json({ limit: "10kb" }));
app.use(morgan("dev"));

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok"
  });
});

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);

// Socket connection
// io.on("connection", (socket) => {
//   console.log("User connected:", socket.id);

//   socket.on("disconnect", () => {
//     console.log("User disconnected:", socket.id);
//   });
// });

// Start application
const startServer = async () => {
  try {
    if (!process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32) {
      throw new Error(
        "JWT_SECRET must be configured with at least 32 characters"
      );
    }

    await connectDB();

    await seedAdmin();

    const PORT = process.env.PORT || 5000;

    httpServer.listen(PORT, () => {
      console.log(`Krikbuzz Live Server running on port ${PORT}`);
    });

    if (process.env.DISABLE_SIMULATOR !== "true") {
      startDemoSimulator();
    }

  } catch (error) {
    console.error("Server Startup Error:", error.message);
    process.exit(1);
  }
};

startServer();
