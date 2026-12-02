import { MongoClient, MongoServerError } from "mongodb";

export async function connectMongoDatabase(uri: string): Promise<MongoClient> {
  try {
    return await MongoClient.connect(uri, { serverSelectionTimeoutMS: 5_000 });
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    if (cause instanceof MongoServerError && (cause.code === 18 || /authentication failed/i.test(cause.message))) {
      throw new Error("MongoDB authentication failed at startup. Check the database credentials in MONGODB_URI.");
    }
    const code = cause instanceof Error && "code" in cause ? cause.code : undefined;
    const reason = typeof code === "number" || (typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code))
      ? code
      : cause instanceof Error ? cause.name : "unknown error";
    const syscall = cause instanceof Error && "syscall" in cause ? cause.syscall : undefined;
    if (syscall === "querySrv" || syscall === "queryTxt") {
      throw new Error(`MongoDB DNS lookup failed at startup (${syscall} ${reason}). Check DNS or use the standard mongodb:// URI from Atlas.`);
    }
    throw new Error(`Could not connect to MongoDB at startup (${reason}). Check MONGODB_URI and database connectivity.`);
  }
}
