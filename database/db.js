import dns from "node:dns";
import mongoose from "mongoose";

const MONGO_OPTIONS = {
  dbName: "blogging",
  family: 4,
};

const isSrvLookupError = (err) =>
  err?.syscall === "querySrv" ||
  (err?.code === "ENOTFOUND" && String(err?.hostname || "").startsWith("_mongodb._tcp."));

/**
 * Connect to MongoDB, retrying SRV lookups with public DNS if the host resolver fails.
 */
export const dbConnect = async () => {
  const uri = process.env.URI?.trim();
  if (!uri) {
    throw new Error("Missing MongoDB connection string: set the URI environment variable.");
  }

  try {
    await mongoose.connect(uri, MONGO_OPTIONS);
    console.log("Connected Successfully to MongoDB");
  } catch (err) {
    if (!uri.startsWith("mongodb+srv://") || !isSrvLookupError(err)) {
      throw err;
    }

    console.warn("MongoDB SRV DNS lookup failed on default resolver; retrying with public DNS (8.8.8.8, 1.1.1.1)...");
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
    await mongoose.connect(uri, MONGO_OPTIONS);
    console.log("Connected Successfully to MongoDB");
  }
};